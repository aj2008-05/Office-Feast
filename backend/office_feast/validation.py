"""Validation shared by Lambda and local tests."""

import re
from datetime import datetime, timedelta, timezone

OFFICE = timezone(timedelta(hours=5, minutes=30), "IST")
EVENT_FIELDS = {
    "eventName", "description", "eventDate", "startTime", "endTime", "venue",
    "registrationDeadline", "organiserName", "organiserEmail",
}
CATEGORIES = ("Starters", "Main Course", "Rice and Breads", "Desserts", "Beverages", "Snacks")
LABELS = ("Vegetarian", "Non-vegetarian", "Vegan", "Other / Not specified")


class ApiError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code


def require(condition, message):
    if not condition:
        raise ApiError(400, "VALIDATION_ERROR", message)


def fields(obj, required, optional=()):
    require(isinstance(obj, dict), "Expected a JSON object.")
    require(required <= obj.keys(), "Missing required fields.")
    require(obj.keys() <= required.union(optional), "Unexpected fields.")


def text(value, name, limit=254):
    require(isinstance(value, str), f"{name} must be text.")
    value = value.strip()
    require(0 < len(value) <= limit and "\x00" not in value, f"Invalid {name}.")
    return value


def number(value, name):
    require(type(value) is int and 1 <= value <= 1_000_000, f"Invalid {name}.")
    return value


def event_time(event, key):
    return datetime.fromisoformat(event["eventDate"] + "T" + event[key]).replace(tzinfo=OFFICE)


def event_input(body, now):
    fields(body, EVENT_FIELDS, {"organiserPhone", "maxParticipants", "status"})
    event = {k: text(body[k], k, 2000 if k == "description" else 254) for k in EVENT_FIELDS}
    if "organiserPhone" in body:
        event["organiserPhone"] = text(body["organiserPhone"], "organiserPhone")
    if "maxParticipants" in body:
        event["maxParticipants"] = number(body["maxParticipants"], "maxParticipants")
    event["status"] = body.get("status", "Draft")
    require(event["status"] in ("Draft", "Open"), "Create a Draft or Open event.")
    require(re.fullmatch(r"[^@\s.]+(?:\.[^@\s.]+)*@(?:[\w-]+\.)+[A-Za-z]{2,}",
                         event["organiserEmail"]), "Invalid organiser email.")
    require(re.fullmatch(r"\d{4}-\d{2}-\d{2}", event["eventDate"]), "Invalid event date.")
    for key in ("startTime", "endTime"):
        require(re.fullmatch(r"\d{2}:\d{2}", event[key]), "Use HH:mm for event times.")
    deadline = event["registrationDeadline"]
    require(re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z", deadline),
            "Use a UTC registration deadline ending in Z.")
    try:
        start = event_time(event, "startTime")
        end = event_time(event, "endTime")
        cutoff = datetime.fromisoformat(deadline)
    except ValueError:
        raise ApiError(400, "VALIDATION_ERROR", "Invalid date or time.") from None
    require(cutoff < start < end, "Deadline must precede start, and start must precede end.")
    require(event["status"] == "Draft" or now < cutoff, "Opening requires a future deadline.")
    return event


def tags(values, name):
    require(isinstance(values, list) and len(values) <= 30, f"Invalid {name} list.")
    unique = {}
    for item in values:
        label = " ".join(text(item, name, 100).split())
        unique.setdefault(label.casefold(), label)
    return list(unique.values())


def dish_input(body):
    fields(body, {"dishName", "category", "ingredients", "declaredAllergens",
                  "estimatedServings", "dietaryClassification"}, {"notes"})
    require(body["category"] in CATEGORIES, "Unknown dish category.")
    labels = body["dietaryClassification"]
    require(isinstance(labels, list) and len(labels) == 1 and labels[0] in LABELS,
            "Choose one dietary classification.")
    dish = dict(body)
    dish["dishName"] = text(body["dishName"], "dishName")
    number(body["estimatedServings"], "estimatedServings")
    dish["ingredients"] = tags(body["ingredients"], "ingredients")
    require(dish["ingredients"], "Include at least one ingredient.")
    dish["declaredAllergens"] = tags(body["declaredAllergens"], "declaredAllergens")
    if "notes" in body:
        dish["notes"] = text(body["notes"], "notes", 2000)
    return dish


def registration_input(body):
    fields(body, {"employeeName", "rsvpStatus"}, {
        "department", "comments", "bringingDish", "dietaryPreferences", "allergies", "dishes",
    })
    status = body["rsvpStatus"]
    intent = body.get("bringingDish", False)
    dishes = body.get("dishes", [])
    require(status in ("Attending", "Not Attending"), "Invalid RSVP status.")
    require(type(intent) is bool, "bringingDish must be a boolean.")
    require(isinstance(dishes, list) and len(dishes) <= 10, "Submit up to ten dishes.")
    require(not intent or status == "Attending", "Only attendees can bring food.")
    require(intent or not dishes, "Remove dishes when not bringing food.")
    record = {
        "employeeName": text(body["employeeName"], "employeeName"),
        "rsvpStatus": status,
        "bringingDish": intent,
        "dietaryPreferences": tags(body.get("dietaryPreferences", []), "dietaryPreferences"),
        "allergies": tags(body.get("allergies", []), "allergies"),
    }
    for key in ("department", "comments"):
        if key in body:
            record[key] = text(body[key], key, 2000 if key == "comments" else 254)
    return record, [dish_input(dish) for dish in dishes]
