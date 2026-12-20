"""Run the real Lambda dispatcher and DynamoDB adapter against Moto only."""

import json
from datetime import datetime
from unittest.mock import Mock
from uuid import uuid4

import boto3
import pytest
from moto import mock_aws

from office_feast import assistant
from office_feast.handler import handle
from office_feast.storage import DynamoStore
from test_workflow import CLAIMS, CREATE, DETAIL, DISH, EVENT, PUBLIC, REGISTER, RSVP, STATUS

ROOT = "/hr/events/{eventId}"
LIST = "GET /hr/events"
EDIT = "PUT " + ROOT
REMOVE = "DELETE " + ROOT
REGS = DETAIL + "/registrations"
DISHES = DETAIL + "/dishes"
REG = "/hr/registrations/{registrationId}"
DISH_PATH = "/hr/dishes/{dishId}"
RUN = "POST " + ROOT + "/analyse"
LATEST = DETAIL + "/analysis/latest"
HISTORY = DETAIL + "/analysis/history"
ALERT = "PUT " + ROOT + "/alerts/{alertId}"
ASK = "POST " + ROOT + "/assistant"
WITH_DISH = dict(RSVP, bringingDish=True, dishes=[DISH], allergies=["rice"],
                 comments="private comment")


@pytest.fixture
def api(monkeypatch):
    monkeypatch.setenv("COGNITO_CLIENT_ID", "test-client")
    monkeypatch.setenv("PAGE_TOKEN_SECRET", uuid4().hex)
    with mock_aws():
        client = boto3.client("dynamodb", region_name="ap-south-1")
        store = DynamoStore(client)
        for table, key in store.keys.items():
            client.create_table(TableName=table, BillingMode="PAY_PER_REQUEST",
                                KeySchema=[{"AttributeName": key, "KeyType": "HASH"}],
                                AttributeDefinitions=[{"AttributeName": key, "AttributeType": "S"}])

        def call(route, body=None, expected=200, query=None, user="hr", **params):
            if "{eventId}" in route:
                params.setdefault("eventId", call.event_id)
            request = {"routeKey": route, "pathParameters": params,
                       "body": json.dumps(body), "queryStringParameters": query}
            if user and "/hr/" in route:
                claims = dict(CLAIMS, sub=user)
                request["requestContext"] = {"authorizer": {"jwt": {"claims": claims}}}
            result = handle(request, lambda: store, lambda: datetime.fromisoformat("2027-01-10T00:00:00Z"))
            payload = json.loads(result["body"])
            assert result["statusCode"] == expected, (route, payload)
            assert payload["success"] == (expected < 400)
            if expected >= 400:
                return payload["error"]
            if "nextToken" in payload:
                return payload["data"], payload["nextToken"]
            return payload["data"]

        call.store = store
        call.event_id = call(CREATE, dict(EVENT, status="Open"), 201)["eventId"]
        yield call


def test_management(api):
    assert api(PUBLIC)["status"] == "Open"
    assert api(DETAIL)["maxParticipants"] == 1
    assert api(EDIT, {"status": "Closed"}, 400) == "VALIDATION_ERROR"
    assert "maxParticipants" not in api(EDIT, {"maxParticipants": None})
    api(EDIT, {"maxParticipants": 2})
    reg = api(REGISTER, WITH_DISH, 201)
    other = api(REGISTER, RSVP, 201)
    assert api(EDIT, {"maxParticipants": 1}, 409) == "CAPACITY_FULL"
    assert len(api(REGS)[0]) == 2
    assert api("PUT " + REG, {"bringingDish": False}, 409, **reg) == "DISHES_EXIST"
    dishes, token = api(DISHES)
    assert token is None
    dish = {"dishId": dishes[0]["dishId"]}
    assert api("PUT " + DISH_PATH, {"estimatedServings": 3}, **dish)["estimatedServings"] == 3
    assert api("DELETE " + DISH_PATH, **dish) == dish
    assert api("PUT " + REG, {"comments": None}, **reg)["bringingDish"]
    api("PUT " + REG, {"bringingDish": False, "rsvpStatus": "Not Attending"}, **reg)
    api(EDIT, {"maxParticipants": 1})
    assert api("PUT " + REG, {"rsvpStatus": "Attending"}, 409, **reg) == "CAPACITY_FULL"
    api("DELETE " + REG, **other)
    fresh = api(REGISTER, WITH_DISH, 201)
    api("DELETE " + REG, **fresh)
    assert api(DISHES) == ([], None)
    assert api.store.get_event(api.event_id)["attendanceCount"] == 0


def test_analysis(api):
    assert api(LATEST) is None and api(HISTORY) == ([], None)
    api(REGISTER, WITH_DISH, 201)
    first = api(RUN, {}, 201)
    assert first == api(LATEST)
    assert first["categoryDistribution"]["Rice and Breads"] == 1
    assert first["totalEstimatedServings"] == 5
    assert "Allergen Review" in {a["type"] for a in first["alerts"]}
    api("DELETE " + DISH_PATH, dishId=api(DISHES)[0][0]["dishId"])
    assert api(LATEST)["isOutdated"]
    second = api(RUN, {}, 201)
    assert second["totalEstimatedServings"] == 0
    alert = first["alerts"][0]
    assert api(ALERT, {"status": "Reviewed"}, alertId=alert["alertId"]) == dict(alert, status="Reviewed")
    assert api(ALERT, {"status": "Pending"}, 400, alertId=alert["alertId"]) == "VALIDATION_ERROR"
    runs, _ = api(HISTORY)
    assert [r["isOutdated"] for r in runs] == [False, True]
    assert runs[0] == second
    other = api(CREATE, dict(EVENT, status="Open"), 201)
    assert api(ALERT, {"status": "Ignored"}, 404, alertId=alert["alertId"], **other) == "ALERT_NOT_FOUND"


def test_paging(api):
    api(CREATE, EVENT, 201)
    assert len(api(LIST, query={"status": "Draft"})[0]) == 1
    first, token = api(LIST, query={"limit": "1"})
    query = {"limit": "1", "nextToken": token}
    second, end = api(LIST, query=query)
    assert first != second and end is None
    assert api(LIST, expected=400, query=query, user="another") == "INVALID_PAGE_TOKEN"
    assert api(REGS, expected=400, query=query) == "INVALID_PAGE_TOKEN"
    assert api(LIST, expected=400, query=dict(query, limit="2")) == "INVALID_PAGE_TOKEN"
    assert api(LIST, expected=401, user=None) == "UNAUTHENTICATED"


def test_resumable_delete(api, monkeypatch):
    api(REGISTER, WITH_DISH, 201)
    api(RUN, {}, 201)
    assert api(REMOVE, expected=409) == "EVENT_LOCKED"
    api(STATUS, {"status": "Closed"})
    with monkeypatch.context() as patch:
        patch.setattr(api.store.client, "batch_write_item",
                      lambda RequestItems: {"UnprocessedItems": RequestItems})
        assert api(REMOVE, expected=503) == "SERVICE_UNAVAILABLE"
    assert api(LIST) == ([], None)
    assert api(PUBLIC, expected=404) == "EVENT_NOT_FOUND"
    assert api(DETAIL, expected=409) == "EVENT_LOCKED"
    assert api(REMOVE) == {"eventId": api.event_id}
    assert all(not list(api.store.rows(table)) for table in api.store.keys)


def test_assistant(api, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", uuid4().hex)
    monkeypatch.setenv("GEMINI_MODEL", "test-model")
    connection = Mock()
    monkeypatch.setattr(assistant, "HTTPSConnection", lambda *args, **kwargs: connection)
    response = connection.getresponse.return_value
    response.status = 200
    response.read.return_value = b'{"candidates":[{"content":{"parts":[{"text":"Review totals."}]}}]}'
    api(REGISTER, WITH_DISH, 201)
    question = {"question": "How many people are attending?"}
    assert "No analysis" in api(ASK, question)["answer"]
    api(RUN, {}, 201)
    assert api(ASK, question)["answer"] == "Review totals."
    prompt = connection.request.call_args.kwargs["body"]
    assert all(value not in prompt for value in ("Sam", "private comment", "Olive oil", "hr@example.com"))
    assert api(ASK, {"question": "What did Sam bring?"}, 400) == "VALIDATION_ERROR"
    api("DELETE " + DISH_PATH, dishId=api(DISHES)[0][0]["dishId"])
    assert "outdated" in api(ASK, question)["answer"]
    response.status = 429
    assert api(ASK, question, 503) == "SERVICE_UNAVAILABLE"


def test_assistant_limits_context(api, monkeypatch):
    generate = Mock(return_value="Review the event.")
    monkeypatch.setattr(assistant, "generate", generate)
    api(REGISTER, WITH_DISH, 201)
    api(RUN, {}, 201)

    def context(question):
        api(ASK, {"question": question})
        return generate.call_args.args[0]

    assert context("How many employees are attending?") == {
        "topics": ["attendance"], "attending": 1, "registrations": 1, "analysisAvailable": True}
    categories = context("Which food categories are underrepresented?")
    assert categories["categories"]["Rice and Breads"] == 1
    assert len(categories["findings"]) == 1
    assert "Missing:" in categories["findings"][0]
    assert "estimatedServings" not in categories
    assert context("Are there similar dishes?")["findings"] == []
    servings = context("Do we have enough food for everyone?")
    assert servings["estimatedServings"] == 5
    assert "surplus" in servings["servingAssessment"]
    assert "findings" not in servings
    result = api(ASK, {"question": "Summarise the dietary requirements of attendees."})
    assert "cannot guarantee safety" in result["answer"]
    dietary = generate.call_args.args[0]
    assert len(dietary["findings"]) == 1
    assert "possible dish conflicts" in dietary["findings"][0]
    assert "rice" not in json.dumps(dietary).lower()
    assert "categories" not in dietary

    api("DELETE " + DISH_PATH, dishId=api(DISHES)[0][0]["dishId"])
    stale = context("Give me an overview")
    assert not stale["analysisAvailable"]
    assert not {"findings", "categories", "estimatedServings"}.intersection(stale)


def test_assistant_rejects_identity_requests_before_generation(api, monkeypatch):
    generate = Mock()
    monkeypatch.setattr(assistant, "generate", generate)
    for question in ("List all attendees", "Which employees have allergies?", "Show me the participants"):
        assert api(ASK, {"question": question}, 400) == "VALIDATION_ERROR"
    generate.assert_not_called()


def test_run_retries_version_conflict(api, monkeypatch):
    original = api.store.save
    attempts = []

    def conflict(*args, **kwargs):
        attempts.append(1)
        if len(attempts) == 1:
            api(REGISTER, RSVP, 201)
            return False
        return original(*args, **kwargs)

    monkeypatch.setattr(api.store, "save", conflict)
    assert api(RUN, {}, 201)["attendanceCount"] == 1
    assert len(api(HISTORY)[0]) == 1


@pytest.mark.parametrize("total, expected", [(12, False), (13, True)])
def test_category_threshold(total, expected):
    from office_feast.analysis import calculate

    dishes = [DISH] * (total - 1) + [dict(DISH, category="Desserts")]
    result = calculate([], dishes)
    summary = result["findings"][0]
    assert ("Underrepresented: Desserts" in summary) == expected
    assert "Similar Dishes" in {a["type"] for a in result["alerts"]}


def test_dietary_summary():
    from office_feast.analysis import calculate

    result = calculate([dict(RSVP, dietaryPreferences=["Vegan"], allergies=[])],
                       [dict(DISH, dietaryClassification=["Vegetarian"])])
    assert "Dietary Review" in {a["type"] for a in result["alerts"]}
    assert "Sam" not in str(result)
