import { ERROR_CODES, VALIDATION_LIMITS } from "../config/constants.js";
import { ApiError } from "./httpClient.js";

/**
 * Loops through cursor-paginated endpoints until nextToken is null.
 */
export async function collectAllPages(fetchPage, { limit = VALIDATION_LIMITS.MAX_PAGE_LIMIT } = {}) {
  const items = [];
  let nextToken = undefined;
  const seenTokens = new Set();

  do {
    const response = await fetchPage({ limit, nextToken });
    const pageItems = Array.isArray(response?.data) ? response.data : [];
    items.push(...pageItems);

    const token = response?.nextToken ?? null;
    if (token !== null) {
      if (seenTokens.has(token)) {
        throw new ApiError("Pagination cursor repeated unexpectedly.", {
          status: 500,
          code: ERROR_CODES.INTERNAL_ERROR,
        });
      }
      seenTokens.add(token);
    }
    nextToken = token;
  } while (nextToken !== null);

  return items;
}

/**
 * Reads event detail before and after collecting all registration and dish pages.
 * Retries if updatedAt changes mid-collection, per API_CONTRACT §11.
 */
export async function fetchConsistentEventSnapshot(api, eventId, { maxRetries = 2 } = {}) {
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const beforeRes = await api.getEventDetails(eventId);
    const eventBefore = beforeRes.data;

    const [registrations, dishes] = await Promise.all([
      collectAllPages((params) => api.listEventRegistrations(eventId, params)),
      collectAllPages((params) => api.listEventDishes(eventId, params)),
    ]);

    const afterRes = await api.getEventDetails(eventId);
    const eventAfter = afterRes.data;

    if (eventBefore?.updatedAt === eventAfter?.updatedAt) {
      return {
        event: eventAfter,
        registrations,
        dishes,
      };
    }
  }

  throw new ApiError(
    "Event data changed repeatedly while loading. Please refresh to try again.",
    {
      status: 409,
      code: ERROR_CODES.DATA_CHANGED,
    }
  );
}
