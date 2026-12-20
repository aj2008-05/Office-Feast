import { ERROR_CODES } from "../config/constants.js";
import { ENV } from "../config/env.js";
import { ApiError, getAuthHandlers } from "./httpClient.js";
import { realApi } from "./realApi.js";

const PUBLIC_METHODS = new Set(["getPublicEvent", "submitPublicRegistration"]);

let mockApiPromise = null;

async function getActiveApi() {
  if (import.meta.env.DEV && ENV.useMockApi) {
    if (!mockApiPromise) {
      mockApiPromise = import("./mockApi.js").then((mod) => mod.mockApi);
    }
    return mockApiPromise;
  }
  return realApi;
}

function enforceMockHrAuthIfNeeded(methodName) {
  if (PUBLIC_METHODS.has(methodName)) return;
  const auth = getAuthHandlers();
  const token = auth.getAccessToken();
  if (!token || auth.isSessionExpired()) {
    auth.onUnauthorized();
    throw new ApiError("Authentication is required.", {
      status: 401,
      code: ERROR_CODES.UNAUTHENTICATED,
    });
  }
  if (token === "mock-non-hr-token") {
    auth.onForbidden();
    throw new ApiError("Your account does not belong to the HR group.", {
      status: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  }
}

const METHOD_NAMES = [
  "getPublicEvent",
  "submitPublicRegistration",
  "createEvent",
  "listEvents",
  "getEventDetails",
  "updateEvent",
  "updateEventStatus",
  "deleteEvent",
  "listEventRegistrations",
  "updateRegistration",
  "deleteRegistration",
  "listEventDishes",
  "updateDish",
  "deleteDish",
  "analyseEvent",
  "getLatestAnalysis",
  "listAnalysisHistory",
  "updateAlertStatus",
  "askAssistant",
];

/**
 * Centralised API gateway proxy.
 * Uses mockApi ONLY in development when VITE_USE_MOCK_API=true;
 * never silently falls back to mock data when real API calls fail.
 */
export const apiClient = Object.fromEntries(
  METHOD_NAMES.map((method) => [
    method,
    async (...args) => {
      if (import.meta.env.DEV && ENV.useMockApi) {
        enforceMockHrAuthIfNeeded(method);
      }
      const target = await getActiveApi();
      return target[method](...args);
    },
  ])
);
