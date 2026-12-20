"""Deterministic summaries. No employee text is copied into alerts."""

import re
from datetime import datetime
from itertools import combinations
from uuid import uuid4

from .management import changed, check_editable, snapshot
from .service import read, timestamp
from .validation import ApiError, CATEGORIES, fields, require


def similar_count(dishes):
    names = [set(re.findall(r"[^\W_]+", d["dishName"].casefold())) for d in dishes]
    return sum(1 for a, b in combinations(names, 2)
               if a and b and len(a & b) >= 0.8 * len(a | b))


def serving_assessment(attending, servings):
    if not attending:
        return "No attendees to compare against estimated servings."
    delta = servings - attending
    comparison = "shortage" if delta < 0 else "surplus" if delta else "match"
    return (f"Estimated {comparison} at one serving per attendee. "
            f"{servings} servings for {attending} attending.")


def calculate(registrations, dishes):
    attending = [r for r in registrations if r["rsvpStatus"] == "Attending"]
    allergies = {tag.casefold() for r in attending for tag in r["allergies"]}
    prefs = {tag.casefold() for r in attending for tag in r["dietaryPreferences"]}
    counts = dict.fromkeys(CATEGORIES, 0)
    servings = dietary = allergens = 0
    for dish in dishes:
        counts[dish["category"]] += 1
        servings += dish["estimatedServings"]
        declarations = dish["ingredients"] + dish["declaredAllergens"]
        if allergies.intersection(tag.casefold() for tag in declarations):
            allergens += 1
        label = dish["dietaryClassification"][0]
        if ((prefs and label == "Other / Not specified")
                or ("vegetarian" in prefs and label == "Non-vegetarian")
                or ("vegan" in prefs and label in ("Non-vegetarian", "Vegetarian"))):
            dietary += 1

    findings, alerts = [], []

    def report(kind, message, alert=True):
        findings.append(message)
        if alert:
            alerts.append({"alertId": uuid4().hex, "type": kind, "message": message,
                           "status": "Pending"})

    missing = [k for k, n in counts.items() if not n]
    low = [k for k, n in counts.items() if 0 < n * 12 < len(dishes)]
    if not dishes:
        report("Category Imbalance", "No dishes submitted. Review contributions.")
    elif missing or low:
        report("Category Imbalance", f"Missing: {', '.join(missing) or 'none'}. "
               f"Underrepresented: {', '.join(low) or 'none'}.")
    pairs = similar_count(dishes)
    if pairs:
        report("Similar Dishes", f"Review {pairs} similar dish pairs before making changes.")
    report("Serving Estimate", serving_assessment(len(attending), servings), servings < len(attending))
    custom = prefs - {"vegetarian", "vegan", "non-vegetarian"}
    if dietary or custom:
        report("Dietary Review", f"Review {dietary} possible dish conflicts and "
               f"{len(custom)} unclassified preferences manually.")
    if allergens:
        report("Allergen Review", f"Check declarations for {allergens} possible dish conflicts. "
               "Matches are advisory and cannot establish safety.")
    return {"attendanceCount": len(attending), "totalEstimatedServings": servings,
            "categoryDistribution": counts, "findings": findings, "alerts": alerts}


def run(store, event, body, now):
    # If contributions change while computing, rebuild from a new parent snapshot.
    for _ in range(3):
        try:
            return save_run(store, event, body, now)
        except ApiError as exc:
            if exc.code != "DATA_CHANGED":
                raise
            event = read(store, event["eventId"])
    changed()


def save_run(store, event, body, now):
    check_editable(event)
    fields(body, set())
    rows = snapshot(store, event, store.registrations, store.dishes)
    result = calculate(*rows)
    stamp = timestamp(now, event["updatedAt"])
    result.update(analysisId=uuid4().hex, eventId=event["eventId"], analysedAt=stamp,
                  dataUpdatedAt=event["dataUpdatedAt"])
    if not store.save(event["updatedAt"], dict(event, updatedAt=stamp), analysis=result):
        changed()
    return dict(result, isOutdated=False)


def history(store, event):
    runs, = snapshot(store, event, store.analyses)
    for row in runs:
        row["isOutdated"] = (datetime.fromisoformat(row["dataUpdatedAt"]) !=
                             datetime.fromisoformat(event["dataUpdatedAt"]))
    runs.sort(key=lambda r: r["analysisId"])
    runs.sort(key=lambda r: datetime.fromisoformat(r["analysedAt"]), reverse=True)
    return runs


def update_alert(store, event, alert_id, body, now):
    check_editable(event)
    fields(body, {"status"})
    require(body["status"] in ("Reviewed", "Resolved", "Ignored"), "Invalid alert status.")
    for row in store.rows(store.analyses, event["eventId"]):
        for alert in row["alerts"]:
            if alert["alertId"] == alert_id:
                alert["status"] = body["status"]
                updated = dict(event, updatedAt=timestamp(now, event["updatedAt"]))
                if not store.save(event["updatedAt"], updated, puts=[(store.analyses, row)]):
                    changed()
                return alert
    raise ApiError(404, "ALERT_NOT_FOUND", "Alert not found.")
