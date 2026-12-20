"""API Gateway HTTP API v2 entry point. HR routes require the Cognito JWT authoriser."""

import base64
import json
import logging
import os
from datetime import UTC, datetime
from functools import lru_cache

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from . import service
from .storage import DynamoStore
from .validation import ApiError

log = logging.getLogger(__name__)


def authorise(request):
    # Only API Gateway's verified context is trusted. Never decode a client header here.
    claims = request.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims", {})
    client = os.environ.get("COGNITO_CLIENT_ID")
    if not client or claims.get("token_use") != "access" or claims.get("client_id") != client:
        raise ApiError(401, "UNAUTHENTICATED", "A valid access token is required.")
    groups = claims.get("cognito:groups", [])
    if isinstance(groups, str):
        groups = [item.strip().strip('"') for item in groups.strip("[]").split(",")]
    if not isinstance(groups, list) or "HR" not in groups:
        raise ApiError(403, "FORBIDDEN", "HR access is required.")


def parse_body(request):
    try:
        raw = request.get("body") or ""
        if request.get("isBase64Encoded"):
            raw = base64.b64decode(raw, validate=True)
        else:
            raw = raw.encode("utf-8")
        if len(raw) > 65536:
            raise ApiError(413, "PAYLOAD_TOO_LARGE", "JSON exceeds 64 KiB.")
        body = json.loads(raw.decode("utf-8"))
        # Reject escaped unpaired surrogates before they reach storage.
        json.dumps(body, ensure_ascii=False, allow_nan=False).encode("utf-8")
        return body
    except (ValueError, RecursionError):
        raise ApiError(400, "VALIDATION_ERROR", "Invalid JSON request.") from None


def dispatch(request, store, clock):
    route = request.get("routeKey", "")
    if " /hr/" in route:
        authorise(request)
    if route == "POST /hr/events":
        return 201, service.create(store, parse_body(request), clock())
    event_id = (request.get("pathParameters") or {}).get("eventId")
    if not event_id:
        raise ApiError(404, "EVENT_NOT_FOUND", "Event not found.")
    if route == "GET /public/events/{eventId}":
        event = service.read(store, event_id, public=True)
        return 200, service.project(event, service.PUBLIC)
    if route == "GET /hr/events/{eventId}":
        return 200, service.project(service.read(store, event_id), service.HR)
    if route == "PUT /hr/events/{eventId}/status":
        return 200, service.change_status(store, event_id, parse_body(request), clock())
    if route == "POST /public/events/{eventId}/registrations":
        return 201, service.register(store, event_id, lambda: parse_body(request), clock)
    raise ApiError(404, "EVENT_NOT_FOUND", "Event not found.")


@lru_cache(maxsize=1)
def dynamo():
    return DynamoStore(boto3.client("dynamodb"))


def handle(request, store_factory, clock):
    try:
        status, data = dispatch(request, store_factory(), clock)
        payload = {"success": True, "data": data}
    except ApiError as error:
        status = error.status
        payload = {"success": False, "message": str(error), "error": error.code}
    except (BotoCoreError, ClientError) as error:
        log.error("Storage error: %s", type(error).__name__)
        status = 503
        payload = {"success": False, "message": "Storage unavailable.", "error": "SERVICE_UNAVAILABLE"}
    except Exception as error:
        log.error("Handler error: %s", type(error).__name__)
        status = 500
        payload = {"success": False, "message": "Internal error.", "error": "INTERNAL_ERROR"}
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json", "cache-control": "no-store"},
        "body": json.dumps(payload),
    }


def lambda_handler(event, context):
    return handle(event, dynamo, lambda: datetime.now(UTC))
