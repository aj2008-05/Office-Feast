import { ENV } from "../config/env.js";
import { ERROR_CODES, VALIDATION_LIMITS } from "../config/constants.js";

export class ApiError extends Error {
  constructor(message, { status = 500, code = ERROR_CODES.INTERNAL_ERROR, isNetworkError = false } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.isNetworkError = isNetworkError;
  }
}

let authHandlers = {
  getAccessToken: () => null,
  isSessionExpired: () => false,
  onUnauthorized: () => {},
  onForbidden: () => {},
};

export function registerAuthHandlers(handlers) {
  authHandlers = { ...authHandlers, ...handlers };
}

export function getAuthHandlers() {
  return authHandlers;
}

function fallbackErrorCodeForStatus(status) {
  switch (status) {
    case 400:
      return ERROR_CODES.VALIDATION_ERROR;
    case 401:
      return ERROR_CODES.UNAUTHENTICATED;
    case 403:
      return ERROR_CODES.FORBIDDEN;
    case 404:
      return ERROR_CODES.EVENT_NOT_FOUND;
    case 409:
      return ERROR_CODES.DATA_CHANGED;
    case 413:
      return ERROR_CODES.PAYLOAD_TOO_LARGE;
    case 429:
      return ERROR_CODES.RATE_LIMITED;
    case 503:
      return ERROR_CODES.SERVICE_UNAVAILABLE;
    default:
      return ERROR_CODES.INTERNAL_ERROR;
  }
}

function fallbackMessageForStatus(status) {
  switch (status) {
    case 400:
      return "Please check your inputs and try again.";
    case 401:
      return "Your session has expired. Please sign in again.";
    case 403:
      return "You do not have permission to perform this action.";
    case 404:
      return "The requested resource could not be found.";
    case 409:
      return "This action conflicts with the current event state.";
    case 413:
      return "The submission is too large. Please shorten text or reduce items.";
    case 429:
      return "Too many requests right now. Please wait a moment and try again.";
    case 503:
      return "The service is temporarily unavailable. Please try again shortly.";
    default:
      return "Something went wrong while communicating with the server.";
  }
}

/**
 * Centralised Fetch API client handling Bearer Access Token injection,
 * expiry verification, 64 KiB payload bounds, Lambda envelopes, and envelope-less API Gateway errors.
 */
export async function httpRequest(path, { method = "GET", body, requiresAuth = false } = {}) {
  if (!ENV.apiBaseUrl) {
    throw new ApiError("Backend API base URL is not configured.", {
      status: 503,
      code: ERROR_CODES.SERVICE_UNAVAILABLE,
    });
  }

  const headers = {
    Accept: "application/json",
  };

  let serializedBody;
  if (body !== undefined) {
    serializedBody = JSON.stringify(body);
    const bytes = new TextEncoder().encode(serializedBody).length;
    if (bytes > VALIDATION_LIMITS.MAX_REQUEST_BYTES) {
      throw new ApiError("Request size exceeds the 64 KiB limit.", {
        status: 413,
        code: ERROR_CODES.PAYLOAD_TOO_LARGE,
      });
    }
    headers["Content-Type"] = "application/json";
  }

  if (requiresAuth) {
    const token = authHandlers.getAccessToken();
    if (!token || authHandlers.isSessionExpired()) {
      authHandlers.onUnauthorized();
      throw new ApiError("Your session has expired or is missing. Please sign in again.", {
        status: 401,
        code: ERROR_CODES.UNAUTHENTICATED,
      });
    }
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${ENV.apiBaseUrl}${path}`, {
      method,
      headers,
      body: serializedBody,
    });
  } catch {
    throw new ApiError(
      "Unable to reach the server. Please check your connection before retrying.",
      {
        status: 0,
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        isNetworkError: true,
      }
    );
  }

  const rawText = await response.text();
  let parsed = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok || (parsed && parsed.success === false)) {
    const status = response.status || 500;
    const code = parsed?.error || fallbackErrorCodeForStatus(status);
    const message = parsed?.message || fallbackMessageForStatus(status);

    if (requiresAuth && status === 401) {
      authHandlers.onUnauthorized();
    } else if (requiresAuth && status === 403) {
      authHandlers.onForbidden();
    }

    throw new ApiError(message, { status, code });
  }

  if (!parsed || typeof parsed !== "object") {
    throw new ApiError("Received an unexpected response from the server.", {
      status: response.status || 500,
      code: ERROR_CODES.INTERNAL_ERROR,
    });
  }

  return parsed;
}
