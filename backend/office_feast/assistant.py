"""Send only approved aggregate metrics and topic labels to Gemini."""

import json
import os
import re
from http.client import HTTPSConnection, HTTPException

from .analysis import history
from .management import snapshot
from .validation import ApiError, fields, require, text


def generate(context):
    key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("GEMINI_MODEL", "")
    if not key or not re.fullmatch(r"[A-Za-z0-9._-]+", model):
        raise ApiError(503, "SERVICE_UNAVAILABLE", "Assistant unavailable.")
    prompt = ("Explain the requested potluck topics in plain English using only these facts. "
              "Do not calculate numbers, identify anyone, guarantee safety or claim actions. "
              "Mention missing analysis and treat servings as estimates. "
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


def ask(store, event, body):
    fields(body, {"question"})
    question = text(body["question"], "question", 2000).casefold()
    require(not re.search(r"\b(who|whose|names?|emails?|phones?|contacts?|identify|which employee)\b|@",
                          question), "Ask about aggregate event information only.")
    registrations, dishes = snapshot(store, event, store.registrations, store.dishes)
    for row in registrations:
        for name in row["employeeName"].casefold().split():
            if len(name) > 1:
                require(not re.search(r"\b" + re.escape(name) + r"\b", question),
                        "Ask about aggregate event information only.")
    # Never relay arbitrary user text, free-form tags, names or stored comments.
    topics = {
        "attendance": ("attend", "rsvp", "people", "registr"),
        "servings": ("food", "enough", "serving", "shortage"),
        "categories": ("categor", "missing", "dish", "contribut"),
        "dietary and allergen review": ("diet", "allerg", "conflict", "ingredient"),
        "priorities": ("priorit", "recommend", "suggest", "alert"),
    }
    selected = [k for k, words in topics.items() if any(w in question for w in words)]
    context = {"topics": selected or ["overview"], "registrations": len(registrations),
               "attending": event["attendanceCount"], "dishes": len(dishes)}
    runs = history(store, event)
    warning = ""
    if not runs:
        warning = "No analysis has been run. "
    elif runs[0]["isOutdated"]:
        warning = "The latest analysis is outdated. Its findings are excluded. "
    else:
        current = runs[0]
        context.update(estimatedServings=current["totalEstimatedServings"],
                       categories=current["categoryDistribution"], findings=current["findings"])
    return {"answer": warning + generate(context)}
