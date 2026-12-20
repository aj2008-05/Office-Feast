"""Send only approved aggregate metrics and topic labels to Gemini."""

import json
import os
import re
from http.client import HTTPSConnection, HTTPException

from .analysis import history, serving_assessment
from .management import snapshot
from .validation import ApiError, fields, require, text


def generate(context):
    key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_MODEL", "")
    if not key or not re.fullmatch(r"[A-Za-z0-9._-]+", model):
        raise ApiError(503, "SERVICE_UNAVAILABLE", "Assistant unavailable.")
    prompt = ("Explain the requested potluck topics in plain English using only these facts. "
              "Do not calculate numbers, identify anyone, guarantee safety or claim actions. "
              "Treat servings as estimates and recommendations as optional. "
              "If requested facts are absent, say they are unavailable. "
              "Never infer that a lack of alerts means a dish is safe. "
              + json.dumps(context))
    payload = json.dumps({"contents": [{"parts": [{"text": prompt}]}]})
    connection = HTTPSConnection("generativelanguage.googleapis.com", timeout=10)
    try:
        connection.request("POST", f"/v1beta/models/{model}:generateContent", body=payload,
                           headers={"Content-Type": "application/json", "x-goog-api-key": key})
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError
        candidate = json.loads(response.read())["candidates"][0]
        answer = candidate["content"]["parts"][0]["text"]
        if not isinstance(answer, str) or not answer.strip():
            raise ValueError
        return answer.strip()
    except (OSError, HTTPException, ValueError, KeyError, IndexError, TypeError):
        raise ApiError(503, "SERVICE_UNAVAILABLE", "Assistant unavailable.") from None
    finally:
        connection.close()


def question_topics(question):
    # Only labels from this list can leave the backend, never the raw question.
    topics = {
        "attendance": ("attend", "rsvp", "people", "registr"),
        "servings": ("enough", "serving", "shortage", "surplus", "portion"),
        "categories": ("categor", "missing", "contribut", "underrepresent"),
        "similar dishes": ("similar", "duplicate", "repeated"),
        "dietary and allergen review": ("diet", "allerg", "conflict", "ingredient", "vegan", "vegetarian"),
        "priorities": ("priorit", "recommend", "suggest", "alert", "hr review"),
        "overview": ("overview",),
    }
    selected = {k for k, words in topics.items() if any(w in question for w in words)}
    if not selected and "dish" in question:
        selected.add("categories")
    return selected or {"overview"}


def aggregate_context(topics, attending, registrations, dishes, current):
    overview = bool(topics & {"overview", "priorities"})
    context = {"topics": sorted(topics), "analysisAvailable": current is not None}
    if overview or "attendance" in topics:
        context["registrations"] = len(registrations)
    if overview or topics & {"attendance", "servings"}:
        context["attending"] = attending
    if overview or topics & {"categories", "similar dishes"}:
        context["dishes"] = len(dishes)
    if current is None:
        return context
    if overview or "servings" in topics:
        context["estimatedServings"] = current["totalEstimatedServings"]
    if overview or "categories" in topics:
        context["categories"] = current["categoryDistribution"]
    if overview:
        context["findings"] = current["findings"]
    else:
        # Use typed analysis alerts to avoid disclosing unrelated findings.
        kinds = {"categories": {"Category Imbalance"}, "similar dishes": {"Similar Dishes"},
                 "dietary and allergen review": {"Dietary Review", "Allergen Review"}}
        wanted = {kind for topic in topics for kind in kinds.get(topic, ())}
        if wanted:
            context["findings"] = [a["message"] for a in current["alerts"] if a["type"] in wanted]
        if "servings" in topics:
            context["servingAssessment"] = serving_assessment(attending, current["totalEstimatedServings"])
    return context


def ask(store, event, body):
    fields(body, {"question"})
    question = text(body["question"], "question", 2000).casefold()
    require(not re.search(r"\b(who|whose|names?|e-?mails?|phones?|contacts?|identify|"
                          r"which (employees?|participants?|attendees?)|"
                          r"(list|show|give)( me)? (all |the )?(employees?|participants?|attendees?))\b|@",
                          question), "Ask about aggregate event information only.")
    registrations, dishes = snapshot(store, event, store.registrations, store.dishes)
    for row in registrations:
        for name in row["employeeName"].casefold().split():
            if len(name) > 1:
                require(not re.search(r"\b" + re.escape(name) + r"\b", question),
                        "Ask about aggregate event information only.")
    topics = question_topics(question)
    runs = history(store, event)
    warning = ""
    current = None
    if not runs:
        warning = "No analysis has been run. "
    elif runs[0]["isOutdated"]:
        warning = "The latest analysis is outdated. Its findings are excluded. "
    else:
        current = runs[0]
    context = aggregate_context(topics, event["attendanceCount"], registrations, dishes, current)
    answer = warning + generate(context)
    if "dietary and allergen review" in topics:
        answer += " Verify ingredients and cross-contact risks directly. Declarations cannot guarantee safety."
    return {"answer": answer}
