import { httpRequest } from "./httpClient.js";

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  });
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

/**
 * Production HTTP API client strictly matching the 19 endpoints in API_CONTRACT.md §11.
 */
export const realApi = {
  // 1. Retrieve Public Event Details
  getPublicEvent(eventId) {
    return httpRequest(`/public/events/${encodeURIComponent(eventId)}`);
  },

  // 2. Submit Employee Registration
  submitPublicRegistration(eventId, payload) {
    return httpRequest(`/public/events/${encodeURIComponent(eventId)}/registrations`, {
      method: "POST",
      body: payload,
    });
  },

  // 3. Create Event
  createEvent(payload) {
    return httpRequest("/hr/events", {
      method: "POST",
      body: payload,
      requiresAuth: true,
    });
  },

  // 4. List Events
  listEvents({ status, limit, nextToken } = {}) {
    return httpRequest(`/hr/events${buildQuery({ status, limit, nextToken })}`, {
      requiresAuth: true,
    });
  },

  // 5. Retrieve Event Details
  getEventDetails(eventId) {
    return httpRequest(`/hr/events/${encodeURIComponent(eventId)}`, {
      requiresAuth: true,
    });
  },

  // 6. Update Event
  updateEvent(eventId, payload) {
    return httpRequest(`/hr/events/${encodeURIComponent(eventId)}`, {
      method: "PUT",
      body: payload,
      requiresAuth: true,
    });
  },

  // 7. Update Event Status
  updateEventStatus(eventId, status) {
    return httpRequest(`/hr/events/${encodeURIComponent(eventId)}/status`, {
      method: "PUT",
      body: { status },
      requiresAuth: true,
    });
  },

  // 8. Delete Event
  deleteEvent(eventId) {
    return httpRequest(`/hr/events/${encodeURIComponent(eventId)}`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },

  // 9. List Event Registrations
  listEventRegistrations(eventId, { limit, nextToken } = {}) {
    return httpRequest(
      `/hr/events/${encodeURIComponent(eventId)}/registrations${buildQuery({ limit, nextToken })}`,
      { requiresAuth: true }
    );
  },

  // 10. Update Registration
  updateRegistration(registrationId, payload) {
    return httpRequest(`/hr/registrations/${encodeURIComponent(registrationId)}`, {
      method: "PUT",
      body: payload,
      requiresAuth: true,
    });
  },

  // 11. Delete Registration
  deleteRegistration(registrationId) {
    return httpRequest(`/hr/registrations/${encodeURIComponent(registrationId)}`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },

  // 12. List Event Dishes
  listEventDishes(eventId, { limit, nextToken } = {}) {
    return httpRequest(
      `/hr/events/${encodeURIComponent(eventId)}/dishes${buildQuery({ limit, nextToken })}`,
      { requiresAuth: true }
    );
  },

  // 13. Update Dish
  updateDish(dishId, payload) {
    return httpRequest(`/hr/dishes/${encodeURIComponent(dishId)}`, {
      method: "PUT",
      body: payload,
      requiresAuth: true,
    });
  },

  // 14. Delete Dish
  deleteDish(dishId) {
    return httpRequest(`/hr/dishes/${encodeURIComponent(dishId)}`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },

  // 15. Analyse Event
  analyseEvent(eventId) {
    return httpRequest(`/hr/events/${encodeURIComponent(eventId)}/analyse`, {
      method: "POST",
      body: {},
      requiresAuth: true,
    });
  },

  // 16. Retrieve Latest Analysis
  getLatestAnalysis(eventId) {
    return httpRequest(`/hr/events/${encodeURIComponent(eventId)}/analysis/latest`, {
      requiresAuth: true,
    });
  },

  // 17. Retrieve Analysis History
  listAnalysisHistory(eventId, { limit, nextToken } = {}) {
    return httpRequest(
      `/hr/events/${encodeURIComponent(eventId)}/analysis/history${buildQuery({ limit, nextToken })}`,
      { requiresAuth: true }
    );
  },

  // 18. Update Alert Status
  updateAlertStatus(eventId, alertId, status) {
    return httpRequest(
      `/hr/events/${encodeURIComponent(eventId)}/alerts/${encodeURIComponent(alertId)}`,
      {
        method: "PUT",
        body: { status },
        requiresAuth: true,
      }
    );
  },

  // 19. Ask Gemini About an Event
  askAssistant(eventId, question) {
    return httpRequest(`/hr/events/${encodeURIComponent(eventId)}/assistant`, {
      method: "POST",
      body: { question },
      requiresAuth: true,
    });
  },
};
