"""HR edits use the event version as a guard for every related write."""

from .service import HR, project, read, timestamp
from .validation import (EVENT_FIELDS, ApiError, dish_input, event_input, fields,
                         registration_input, require)


def changed():
    raise ApiError(409, "DATA_CHANGED", "Refresh the event and retry.")


def check_editable(event):
    if event["status"] not in ("Open", "Closed"):
        raise ApiError(409, "EVENT_LOCKED", "This event is read-only.")


def merge(record, body, allowed, nullable=()):
    fields(body, set(), allowed)
    require(body, "Supply at least one field.")
    result = project(record, allowed)
    for key, value in body.items():
        if value is None and key in nullable:
            result.pop(key, None)
        else:
            result[key] = value
    return result


def capacity(event):
    if event.get("maxParticipants", float("inf")) < event["attendanceCount"]:
        raise ApiError(409, "CAPACITY_FULL", "Attendance exceeds capacity.")


def edit_event(store, event_id, body, now):
    event = read(store, event_id)
    if event["status"] == "Completed":
        raise ApiError(409, "EVENT_LOCKED", "Completed events are read-only.")
    optional = {"organiserPhone", "maxParticipants"}
    allowed = EVENT_FIELDS | optional
    values = merge(event, body, allowed, optional)
    # Expired Open events can still have unrelated metadata corrected.
    if "registrationDeadline" in body and event["status"] == "Open":
        values["status"] = "Open"
    validated = event_input(values, now)
    validated["status"] = event["status"]
    updated = {k: v for k, v in event.items() if k not in allowed}
    updated.update(validated, updatedAt=timestamp(now, event["updatedAt"]))
    capacity(updated)
    if not store.save(event["updatedAt"], updated):
        changed()
    return project(updated, HR)


def delete_event(store, event_id, now):
    event = store.get_event(event_id)
    if not event:
        raise ApiError(404, "EVENT_NOT_FOUND", "Event not found.")
    if event["status"] not in ("Draft", "Closed"):
        raise ApiError(409, "EVENT_LOCKED", "Only Draft or Closed events can be deleted.")
    if not event.get("deletingAt"):
        previous = event["updatedAt"]
        event["deletingAt"] = event["updatedAt"] = timestamp(now, previous)
        if not store.save(previous, event):
            changed()
    store.remove_event(event)
    return {"eventId": event_id}


def modify_child(store, kind, identity, body, now, *, delete):
    is_reg = kind == "registration"
    table = store.registrations if is_reg else store.dishes
    key = kind + "Id"
    record = store.get(table, identity)
    if not record:
        raise ApiError(404, kind.upper() + "_NOT_FOUND", "Record not found.")
    event = read(store, record["eventId"])
    check_editable(event)
    # The parent must be read before the canonical child snapshot.
    if store.get(table, identity) != record:
        changed()
    previous = event["updatedAt"]
    stamp = timestamp(now, previous)
    event.update(updatedAt=stamp, dataUpdatedAt=stamp)
    deletes = []
    puts = []
    if is_reg:
        linked = [d for d in store.rows(store.dishes, event["eventId"])
                  if d["registrationId"] == identity]
        event["attendanceCount"] -= int(record["rsvpStatus"] == "Attending")
        if delete:
            deletes.extend((store.dishes, d["dishId"]) for d in linked)
        else:
            optional = {"department", "comments"}
            allowed = optional | {"employeeName", "bringingDish", "rsvpStatus",
                                  "allergies", "dietaryPreferences"}
            values = merge(record, body, allowed, optional)
            if linked and (values["bringingDish"] is False or values["rsvpStatus"] == "Not Attending"):
                raise ApiError(409, "DISHES_EXIST", "Remove associated dishes first.")
            updated, _ = registration_input(values)
            event["attendanceCount"] += int(updated["rsvpStatus"] == "Attending")
            capacity(event)
    else:
        parent = store.get(store.registrations, record["registrationId"])
        if not parent or parent["eventId"] != event["eventId"]:
            changed()
        if not delete:
            allowed = {"dishName", "category", "ingredients", "declaredAllergens",
                       "estimatedServings", "dietaryClassification", "notes"}
            updated = dish_input(merge(record, body, allowed, {"notes"}))
    if delete:
        deletes.append((table, identity))
        result = {key: identity}
    else:
        result = project(record, {key, "eventId", "registrationId", "createdAt"})
        result.update(updated, updatedAt=stamp)
        puts.append((table, result))
    if not store.save(previous, event, puts=puts, deletes=deletes):
        changed()
    return result


def snapshot(store, event, *tables):
    event_id = event["eventId"]
    result = [list(store.rows(table, event_id)) for table in tables]
    if read(store, event_id)["updatedAt"] != event["updatedAt"]:
        changed()
    return result
