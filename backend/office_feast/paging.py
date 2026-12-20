"""Signed, caller-scoped continuation tokens for small, sorted MVP snapshots."""

import hashlib
import hmac
import json
import os
import re
from dataclasses import dataclass

from .validation import ApiError, require


@dataclass
class Page:
    rows: list
    token: str | None


def paginate(request, rows, status=None):
    query = request.get("queryStringParameters") or {}
    allowed = {"limit", "nextToken"}
    if request["routeKey"] == "GET /hr/events":
        allowed.add("status")
    require(query.keys() <= allowed, "Unknown query parameter.")
    value = query.get("limit", "25")
    require(re.fullmatch(r"[1-9][0-9]?|100", value), "Use a limit from 1 to 100.")
    size = int(value)
    claims = request["requestContext"]["authorizer"]["jwt"]["claims"]
    scope = [request["routeKey"], request.get("pathParameters"), status, size, claims.get("sub")]

    def sign(offset):
        secret = os.environ.get("PAGE_TOKEN_SECRET", "")
        if len(secret) < 32 or not claims.get("sub"):
            raise ApiError(503, "SERVICE_UNAVAILABLE", "Pagination unavailable.")
        message = json.dumps([scope, offset], sort_keys=True).encode()
        return f"{offset}." + hmac.digest(secret.encode(), message, hashlib.sha256).hex()

    start = 0
    if "nextToken" in query:
        token = query["nextToken"]
        if not re.fullmatch(r"[1-9][0-9]{0,15}\.[a-f0-9]{64}", token):
            raise ApiError(400, "INVALID_PAGE_TOKEN", "Invalid page token.")
        start = int(token.split(".")[0])
        if not hmac.compare_digest(token, sign(start)):
            raise ApiError(400, "INVALID_PAGE_TOKEN", "Invalid page token.")
    end = start + size
    return Page(rows[start:end], sign(end) if end < len(rows) else None)
