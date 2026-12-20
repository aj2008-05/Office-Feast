"""DynamoDB operations. The parent version guards the entire registration transaction."""

import os
import time
from decimal import Decimal

from .validation import ApiError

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


def decode(item):
    decoder = TypeDeserializer()
    result = {k: decoder.deserialize(v) for k, v in item.items()}
    # The schema uses integer numbers exclusively, including category counts.
    for key, value in result.items():
        if isinstance(value, Decimal):
            result[key] = int(value)
    if "categoryDistribution" in result:
        result["categoryDistribution"] = {k: int(v) for k, v in result["categoryDistribution"].items()}
    return result


class DynamoStore:
    def __init__(self, client):
        self.client = client
        self.events = os.getenv("EVENTS_TABLE", "Events")
        self.registrations = os.getenv("REGISTRATIONS_TABLE", "Registrations")
        self.dishes = os.getenv("DISHES_TABLE", "Dishes")

        self.analyses = os.getenv("ANALYSIS_RESULTS_TABLE", "AnalysisResults")
        self.keys = {self.events: "eventId", self.registrations: "registrationId",
                     self.dishes: "dishId", self.analyses: "analysisId"}

    def get_event(self, event_id):
        return self.get(self.events, event_id)

    def get(self, table, identity):
        result = self.client.get_item(
            TableName=table, Key=encode({self.keys[table]: identity}), ConsistentRead=True,
        )
        return decode(result["Item"]) if "Item" in result else None

    def rows(self, table, event_id=None):
        # A GSI may omit recent writes. Use complete base table reads for MVP snapshots.
        args = {"TableName": table, "ConsistentRead": True}
        if event_id:
            args.update(FilterExpression="eventId = :id",
                        ExpressionAttributeValues=encode({":id": event_id}))
        for page in self.client.get_paginator("scan").paginate(**args):
            for item in page["Items"]:
                yield decode(item)

    def remove_event(self, event):
        # Parent is already marked. A later DELETE can resume after an interruption.
        for table in (self.dishes, self.registrations, self.analyses):
            key = self.keys[table]
            ids = [row[key] for row in self.rows(table, event["eventId"])]
            for start in range(0, len(ids), 25):
                pending = {table: [{"DeleteRequest": {"Key": encode({key: value})}}
                                   for value in ids[start:start + 25]]}
                for attempt in range(4):
                    result = self.client.batch_write_item(RequestItems=pending)
                    pending = result.get("UnprocessedItems", {})
                    if not pending.get(table):
                        break
                    time.sleep(0.05 * 2**attempt)
            if next(self.rows(table, event["eventId"]), None):
                raise ApiError(503, "SERVICE_UNAVAILABLE", "Retry deletion to finish cleanup.")
        self.client.delete_item(
            TableName=self.events, Key=encode({"eventId": event["eventId"]}),
            ConditionExpression="deletingAt = :stamp",
            ExpressionAttributeValues=encode({":stamp": event["deletingAt"]}),
        )

    def create(self, event):
        self.client.put_item(**insert(self.events, "eventId", event))

    def save(self, previous, event, registration=None, dishes=(), *, puts=(), deletes=(), analysis=None):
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
        if analysis:
            writes.append({"Put": insert(self.analyses, "analysisId", analysis)})
        for table, row in puts:
            writes.append({"Put": {"TableName": table, "Item": encode(row),
                                  "ConditionExpression": f"attribute_exists({self.keys[table]})"}})
        for table, identity in deletes:
            writes.append({"Delete": {"TableName": table, "Key": encode({self.keys[table]: identity})}})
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
