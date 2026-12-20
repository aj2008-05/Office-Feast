"""Offline API tests using synthetic HTTP API v2 events and a versioned test store."""

import json
from datetime import datetime
from unittest.mock import Mock

import pytest
from botocore.exceptions import ClientError

from office_feast.handler import handle
from office_feast.storage import DynamoStore, encode

CREATE = "POST /hr/events"
STATUS = "PUT /hr/events/{eventId}/status"
DETAIL = "GET /hr/events/{eventId}"
PUBLIC = "GET /public/events/{eventId}"
REGISTER = "POST /public/events/{eventId}/registrations"

EVENT = {
    "eventName": "Team lunch", "description": "Office potluck", "venue": "Hall",
    "eventDate": "2027-01-15", "startTime": "12:00", "endTime": "15:00",
    "registrationDeadline": "2027-01-12T18:00:00Z", "organiserEmail": "hr@example.com",
    "organiserName": "HR Team", "maxParticipants": 1,
}
DISH = {
    "dishName": "Rice", "category": "Rice and Breads", "estimatedServings": 5,
    "ingredients": ["Rice", "  rice ", "Olive   oil"], "declaredAllergens": [],
    "dietaryClassification": ["Vegan"],
}
RSVP = {"employeeName": "Sam", "rsvpStatus": "Attending"}
CLAIMS = {"token_use": "access", "client_id": "test-client", "cognito:groups": ["HR"]}


class Store:
    def __init__(self):
        self.event = None
        self.registrations = []
        self.dishes = []

    def create(self, event):
        self.event = event

    def get_event(self, event_id):
        if self.event and self.event["eventId"] == event_id:
            return self.event.copy()

    def save(self, previous, event, registration=None, dishes=()):
        if self.event["updatedAt"] != previous:
            return False
        self.event = event
        if registration:
            self.registrations.append(registration)
            self.dishes.extend(dishes)
        return True


@pytest.fixture
def store(monkeypatch):
    monkeypatch.setenv("COGNITO_CLIENT_ID", "test-client")
    return Store()


def call(store, route, body=None, *, claims=None, at="2027-01-12T17:59:59Z", raw=None):
    event = store.event or {}
    request = {
        "routeKey": route,
        "pathParameters": {"eventId": event.get("eventId", "missing")},
        "body": json.dumps(body) if raw is None else raw,
    }
    if claims is None and " /hr/" in route:
        claims = CLAIMS
    if claims:
        request["requestContext"] = {"authorizer": {"jwt": {"claims": claims}}}
    result = handle(request, lambda: store, lambda: datetime.fromisoformat(at))
    payload = json.loads(result["body"])
    assert payload["success"] == (result["statusCode"] < 400)
    return result["statusCode"], payload.get("data", payload.get("error"))


@pytest.fixture
def opened(store):
    assert call(store, CREATE, dict(EVENT, status="Open"))[0] == 201
    return store


def test_event_to_registration(store):
    status, result = call(store, CREATE, EVENT)
    assert status == 201 and result == {"eventId": store.event["eventId"]}
    assert call(store, PUBLIC) == (404, "EVENT_NOT_FOUND")
    assert call(store, REGISTER, RSVP) == (409, "REGISTRATION_CLOSED")
    status, hr = call(store, STATUS, {"status": "Open"})
    assert status == 200 and hr["status"] == "Open"
    assert set(hr) == set(EVENT) | {"eventId", "createdAt", "updatedAt", "status"}
    assert call(store, DETAIL) == (200, hr)
    status, public = call(store, PUBLIC)
    assert status == 200 and set(public) == set(hr) - {"maxParticipants", "createdAt", "updatedAt"}
    status, result = call(store, REGISTER, dict(RSVP, bringingDish=True, dishes=[DISH, DISH]))
    assert status == 201 and len(store.dishes) == 2
    assert store.dishes[0]["ingredients"] == ["Rice", "Olive oil"]
    assert all(d["registrationId"] == result["registrationId"] for d in store.dishes)
    assert store.event["dataUpdatedAt"] > hr["updatedAt"]
    assert call(store, REGISTER, RSVP) == (409, "CAPACITY_FULL")
    assert call(store, REGISTER, dict(RSVP, rsvpStatus="Not Attending"))[0] == 201
    assert store.event["attendanceCount"] == 1 and len(store.registrations) == 2


@pytest.mark.parametrize("claims, expected", [
    ({}, 401), (dict(CLAIMS, token_use="id"), 401), (dict(CLAIMS, client_id="wrong"), 401),
    (dict(CLAIMS, **{"cognito:groups": ["HR-admin"]}), 403),
    (dict(CLAIMS, **{"cognito:groups": "[HR]"}), 201),
])
def test_permissions(store, claims, expected):
    assert call(store, CREATE, EVENT, claims=claims)[0] == expected
    assert bool(store.event) == (expected == 201)


@pytest.mark.parametrize("changes", [
    {"status": "Completed"}, {"organiserEmail": "invalid"}, {"attendanceCount": 0},
    {"maxParticipants": True}, {"eventDate": "2027-02-29"}, {"startTime": "15:00"},
    {"registrationDeadline": "2027-01-15T06:30:00Z"},  # Noon IST is the event start.
    {"registrationDeadline": "2027-01-12T18:00:00"},
])
def test_event_validation(store, changes):
    assert call(store, CREATE, dict(EVENT, **changes)) == (400, "VALIDATION_ERROR")


@pytest.mark.parametrize("changes", [
    {"employeeName": " "}, {"dishes": [DISH]}, {"bringingDish": 1}, {"allergies": None},
    {"rsvpStatus": "Not Attending", "bringingDish": True},
    {"bringingDish": True, "dishes": [DISH] * 11},
    {"bringingDish": True, "dishes": [DISH, dict(DISH, estimatedServings=False)]},
    {"bringingDish": True, "dishes": [dict(DISH, dietaryClassification="Vegan")]},
    {"bringingDish": True, "dishes": [dict(DISH, ingredients=[])]},
])
def test_invalid_submissions_write_nothing(opened, changes):
    assert call(opened, REGISTER, dict(RSVP, **changes)) == (400, "VALIDATION_ERROR")
    assert not opened.registrations and not opened.dishes and not opened.event["attendanceCount"]


def test_boundaries(opened):
    assert call(opened, REGISTER, raw="{")[0] == 400
    assert call(opened, REGISTER, raw=" " * 65537)[0] == 413
    assert call(opened, REGISTER, RSVP, at="2027-01-12T18:00:00Z") == (409, "REGISTRATION_CLOSED")
    assert call(opened, REGISTER, dict(RSVP, bringingDish=True))[0] == 201


def test_status_transitions(opened):
    assert call(opened, STATUS, {"status": None}) == (400, "VALIDATION_ERROR")
    assert call(opened, STATUS, {"status": "Completed"}) == (409, "INVALID_TRANSITION")
    assert call(opened, STATUS, {"status": "Closed"})[0] == 200
    assert call(opened, PUBLIC)[1]["status"] == "Closed"
    assert call(opened, STATUS, {"status": "Open"}, at="2027-01-12T18:00:00Z")[0] == 409
    assert call(opened, STATUS, {"status": "Completed"}, at="2027-01-15T09:30:00Z")[0] == 200
    assert call(opened, REGISTER, RSVP)[0] == 409


def test_last_place_conflict(opened, monkeypatch):
    # Interleave a competing write between the first read and its conditional save.
    original = opened.save

    def competing_write(*args):
        monkeypatch.setattr(opened, "save", original)
        assert call(opened, REGISTER, dict(RSVP, employeeName="Alex"))[0] == 201
        return original(*args)

    monkeypatch.setattr(opened, "save", competing_write)
    assert call(opened, REGISTER, RSVP) == (409, "CAPACITY_FULL")
    assert [r["employeeName"] for r in opened.registrations] == ["Alex"]


def test_dynamo_transaction(opened):
    client = Mock()
    db = DynamoStore(client)
    client.get_item.return_value = {"Item": encode(opened.event)}
    request = {
        "routeKey": REGISTER, "pathParameters": {"eventId": opened.event["eventId"]},
        "body": json.dumps(dict(RSVP, bringingDish=True, dishes=[DISH])),
    }
    def clock():
        return datetime.fromisoformat("2027-01-12T17:59:59Z")

    assert handle(request, lambda: db, clock)["statusCode"] == 201
    assert client.get_item.call_args.kwargs["ConsistentRead"]
    writes = client.transact_write_items.call_args.kwargs["TransactItems"]
    assert [w["Put"]["TableName"] for w in writes] == [db.events, db.registrations, db.dishes]
    assert writes[0]["Put"]["Item"]["attendanceCount"] == {"N": "1"}
    assert all("ConditionExpression" in w["Put"] for w in writes)
    client.transact_write_items.side_effect = ClientError(
        {"Error": {"Code": "InternalServerError", "Message": "private detail"}}, "TransactWriteItems"
    )
    response = handle(request, lambda: db, clock)
    assert response["statusCode"] == 503 and "private detail" not in response["body"]
