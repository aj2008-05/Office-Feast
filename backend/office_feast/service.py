"""Event lifecycle and employee registration rules."""

from datetime import UTC, datetime, timedelta
from uuid import uuid4

from .validation import (
    EVENT_FIELDS, ApiError, event_input, event_time, fields, registration_input, require,
)

PUBLIC = EVENT_FIELDS | {"eventId", "organiserPhone", "status"}
HR = PUBLIC | {"maxParticipants", "createdAt", "updatedAt"}
TRANSITIONS = {"Draft": ("Open",), "Open": ("Closed",), "Closed": ("Open", "Completed")}


def timestamp(now, previous=None):
    if previous:
        now = max(now, datetime.fromisoformat(previous) + timedelta(microseconds=1))
    return now.astimezone(UTC).isoformat(timespec="microseconds").replace("+00:00", "Z")


def project(event, keys):
    return {k: event[k] for k in keys if k in event}


def read(store, event_id, public=False):
    event = store.get_event(event_id)
    if not event or (public and (event.get("deletingAt") or event["status"] == "Draft")):
        raise ApiError(404, "EVENT_NOT_FOUND", "Event not found.")
    if event.get("deletingAt"):
        raise ApiError(409, "EVENT_LOCKED", "Event deletion is in progress.")
    return event


def create(store, body, now):
    event = event_input(body, now)
    stamp = timestamp(now)
    event.update(eventId=uuid4().hex, createdAt=stamp, updatedAt=stamp,
                 dataUpdatedAt=stamp, attendanceCount=0)
    store.create(event)
    return {"eventId": event["eventId"]}


def change_status(store, event_id, body, now):
    event = read(store, event_id)
    fields(body, {"status"})
    target = body["status"]
    require(target in ("Draft", "Open", "Closed", "Completed"), "Invalid event status.")
    if target not in TRANSITIONS.get(event["status"], ()):
        raise ApiError(409, "INVALID_TRANSITION", "This status change is not allowed.")
    if target == "Open" and now >= datetime.fromisoformat(event["registrationDeadline"]):
        raise ApiError(409, "INVALID_TRANSITION", "Opening requires a future deadline.")
    if target == "Completed" and now < event_time(event, "endTime"):
        raise ApiError(409, "INVALID_TRANSITION", "The event has not ended yet.")
    previous = event["updatedAt"]
    updated = dict(event, status=target, updatedAt=timestamp(now, previous))
    if not store.save(previous, updated):
        raise ApiError(409, "DATA_CHANGED", "Reload the event before changing status.")
    return project(updated, HR)


def register(store, event_id, parse_body, clock):
    for _ in range(3):
        event = store.get_event(event_id)
        if not event or event.get("deletingAt"):
            raise ApiError(404, "EVENT_NOT_FOUND", "Event not found.")
        now = clock()
        if event["status"] != "Open" or now >= datetime.fromisoformat(event["registrationDeadline"]):
            raise ApiError(409, "REGISTRATION_CLOSED", "Registration is closed.")
        registration, dishes = registration_input(parse_body())
        count = event["attendanceCount"]
        if registration["rsvpStatus"] == "Attending":
            if "maxParticipants" in event and count >= event["maxParticipants"]:
                raise ApiError(409, "CAPACITY_FULL", "No attendance places remain.")
            count += 1
        previous = event["updatedAt"]
        stamp = timestamp(now, previous)
        updated = dict(event, attendanceCount=count, updatedAt=stamp, dataUpdatedAt=stamp)
        reg_id = uuid4().hex
        registration.update(eventId=event_id, registrationId=reg_id, createdAt=stamp, updatedAt=stamp)
        for dish in dishes:
            dish.update(dishId=uuid4().hex, eventId=event_id, registrationId=reg_id,
                        createdAt=stamp, updatedAt=stamp)
        if store.save(previous, updated, registration, dishes):
            return {"registrationId": reg_id}
    raise ApiError(409, "DATA_CHANGED", "Event changed during registration. Please retry.")
