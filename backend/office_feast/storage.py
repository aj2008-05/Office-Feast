"""DynamoDB operations. The parent version guards the entire registration transaction."""

import os

from boto3.dynamodb.types import TypeDeserializer, TypeSerializer
from botocore.exceptions import ClientError


def encode(record):
    serializer = TypeSerializer()
    return {key: serializer.serialize(value) for key, value in record.items()}


def insert(table, key, item):
    return {
        "TableName": table,
        "Item": encode(item),
        "ConditionExpression": f"attribute_not_exists({key})",
    }


class DynamoStore:
    def __init__(self, client):
        self.client = client
        self.events = os.getenv("EVENTS_TABLE", "Events")
        self.registrations = os.getenv("REGISTRATIONS_TABLE", "Registrations")
        self.dishes = os.getenv("DISHES_TABLE", "Dishes")

    def get_event(self, event_id):
        result = self.client.get_item(
            TableName=self.events, Key=encode({"eventId": event_id}), ConsistentRead=True,
        )
        if "Item" not in result:
            return None
        decoder = TypeDeserializer()
        event = {k: decoder.deserialize(v) for k, v in result["Item"].items()}
        for key in ("attendanceCount", "maxParticipants"):
            if key in event:
                event[key] = int(event[key])
        return event

    def create(self, event):
        self.client.put_item(**insert(self.events, "eventId", event))

    def save(self, previous, event, registration=None, dishes=()):
        # Every writer changes updatedAt. A stale reader must recheck status and capacity.
        writes = [{"Put": {
            "TableName": self.events,
            "Item": encode(event),
            "ConditionExpression": "updatedAt = :old AND attribute_not_exists(deletingAt)",
            "ExpressionAttributeValues": encode({":old": previous}),
        }}]
        if registration is not None:
            writes.append({"Put": insert(self.registrations, "registrationId", registration)})
            for dish in dishes:
                writes.append({"Put": insert(self.dishes, "dishId", dish)})
        try:
            self.client.transact_write_items(TransactItems=writes)
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "TransactionCanceledException":
                reasons = exc.response.get("CancellationReasons", [])
                if any(r["Code"] in ("ConditionalCheckFailed", "TransactionConflict")
                       for r in reasons):
                    return False
            raise
        return True
