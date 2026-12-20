import {
  ALLOWED_STATUS_TRANSITIONS,
  ERROR_CODES,
  FOOD_CATEGORIES,
  VALIDATION_LIMITS,
  WRITABLE_ALERT_STATUSES,
} from "../config/constants.js";
import { ApiError } from "../api/httpClient.js";
import { getMockDb, nextMockId, nextMonotonicUtcTimestamp, persistMockDb } from "../mocks/mockDb.js";
import {
  dedupeNormalizedTags,
  hasEventEnded,
  isDeadlineExpired,
  normalizeText,
} from "../utils/formatters.js";
import {
  validateAssistantQuestion,
  validateDishInput,
  validateEventInput,
  validateRegistrationInput,
} from "../utils/validation.js";

function delay(ms = 120) {
  if (typeof import.meta !== "undefined" && import.meta.env?.MODE === "test") {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function throwApiError(message, status, code) {
  throw new ApiError(message, { status, code });
}

function assertNotFaulted({ isAssistant = false } = {}) {
  const { faults } = getMockDb();
  if (faults?.forceApiFailure) {
    throwApiError(
      "Simulated backend outage: unable to complete request right now.",
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE
    );
  }
  if (isAssistant && faults?.forceAssistantUnavailable) {
    throwApiError(
      "The Gemini AI assistant is temporarily unavailable. Dashboard features remain available.",
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE
    );
  }
}

function sanitizeEventForHr(event) {
  const { _internal, ...publicAndHrFields } = event;
  return { ...publicAndHrFields };
}

function sanitizeEventForPublic(event) {
  const out = {
    eventId: event.eventId,
    eventName: event.eventName,
    description: event.description,
    eventDate: event.eventDate,
    startTime: event.startTime,
    endTime: event.endTime,
    venue: event.venue,
    registrationDeadline: event.registrationDeadline,
    organiserName: event.organiserName,
    organiserEmail: event.organiserEmail,
    status: event.status,
  };
  if (event.organiserPhone) {
    out.organiserPhone = event.organiserPhone;
  }
  return out;
}

function paginateItems(items, { limit = VALIDATION_LIMITS.DEFAULT_PAGE_LIMIT, nextToken } = {}) {
  const parsedLimit = Number(limit);
  if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > VALIDATION_LIMITS.MAX_PAGE_LIMIT) {
    throwApiError("Invalid pagination limit.", 400, ERROR_CODES.VALIDATION_ERROR);
  }
  let offset = 0;
  if (nextToken !== undefined && nextToken !== null && nextToken !== "") {
    if (!/^offset:\d+$/.test(String(nextToken))) {
      throwApiError("Invalid pagination cursor.", 400, ERROR_CODES.INVALID_PAGE_TOKEN);
    }
    offset = Number(String(nextToken).split(":")[1]);
    if (offset > items.length) {
      throwApiError("Invalid pagination cursor.", 400, ERROR_CODES.INVALID_PAGE_TOKEN);
    }
  }
  const page = items.slice(offset, offset + parsedLimit);
  const nextOffset = offset + parsedLimit;
  return {
    data: page,
    nextToken: nextOffset < items.length ? `offset:${nextOffset}` : null,
  };
}

function normalizeDishNameForSimilarity(name) {
  return normalizeText(String(name || "").toLowerCase().replace(/[^\w\s]/g, " "));
}

function areDishNamesSimilar(nameA, nameB) {
  const normA = normalizeDishNameForSimilarity(nameA);
  const normB = normalizeDishNameForSimilarity(nameB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  const wordsA = new Set(normA.split(" ").filter(Boolean));
  const wordsB = new Set(normB.split(" ").filter(Boolean));
  const union = new Set([...wordsA, ...wordsB]);
  if (union.size === 0) return false;
  let shared = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) shared += 1;
  }
  return shared / union.size >= 0.8;
}

function runDeterministicAnalysis(event, registrations, dishes) {
  const attending = registrations.filter((r) => r.rsvpStatus === "Attending");
  const attendanceCount = attending.length;
  const totalEstimatedServings = dishes.reduce((sum, d) => sum + (Number(d.estimatedServings) || 0), 0);

  const categoryDistribution = Object.fromEntries(FOOD_CATEGORIES.map((c) => [c, 0]));
  dishes.forEach((d) => {
    if (Object.prototype.hasOwnProperty.call(categoryDistribution, d.category)) {
      categoryDistribution[d.category] += 1;
    }
  });

  const findings = [];
  const alerts = [];

  // 1. Category analysis
  if (dishes.length === 0) {
    findings.push("No dishes have been submitted yet across all six categories.");
    alerts.push({
      alertId: nextMockId("alert"),
      type: "Category Imbalance",
      message: "No dish submissions recorded yet for this event.",
      status: "Pending",
    });
  } else {
    const missing = FOOD_CATEGORIES.filter((c) => categoryDistribution[c] === 0);
    const underrepresented = FOOD_CATEGORIES.filter(
      (c) => categoryDistribution[c] > 0 && categoryDistribution[c] * 12 < dishes.length
    );
    if (missing.length > 0 || underrepresented.length > 0) {
      const parts = [];
      if (missing.length > 0) parts.push(`Missing categories: ${missing.join(", ")}`);
      if (underrepresented.length > 0) parts.push(`Underrepresented: ${underrepresented.join(", ")}`);
      const summary = `${parts.join(". ")}.`.slice(0, 1000);
      findings.push(summary);
      alerts.push({
        alertId: nextMockId("alert"),
        type: "Category Imbalance",
        message: summary,
        status: "Pending",
      });
    }
  }

  // 2. Dish similarity analysis
  let similarPairCount = 0;
  for (let i = 0; i < dishes.length; i += 1) {
    for (let j = i + 1; j < dishes.length; j += 1) {
      if (areDishNamesSimilar(dishes[i].dishName, dishes[j].dishName)) {
        similarPairCount += 1;
      }
    }
  }
  if (similarPairCount > 0) {
    const msg = `${similarPairCount} similar dish name pair(s) flagged for HR review.`;
    findings.push(msg);
    alerts.push({
      alertId: nextMockId("alert"),
      type: "Similar Dishes",
      message: msg,
      status: "Pending",
    });
  }

  // 3. Serving sufficiency
  if (attendanceCount === 0) {
    findings.push("Insufficient attendance data to compare estimated servings.");
  } else if (totalEstimatedServings < attendanceCount) {
    const msg = `Possible food shortage: ${totalEstimatedServings} estimated servings for ${attendanceCount} attending employees (1 serving/attendee baseline).`;
    findings.push(msg);
    alerts.push({
      alertId: nextMockId("alert"),
      type: "Serving Estimate",
      message: msg,
      status: "Pending",
    });
  } else if (totalEstimatedServings === attendanceCount) {
    findings.push(
      `Estimated servings (${totalEstimatedServings}) match confirmed attendance (${attendanceCount}) at 1 serving per attendee.`
    );
  } else {
    findings.push(
      `Possible serving surplus: ${totalEstimatedServings} estimated servings exceed ${attendanceCount} confirmed attendees.`
    );
  }

  // 4. Dietary & Allergen analysis (Attending only, no employee identities in findings/alerts)
  let dietaryConflictCount = 0;
  let allergenOverlapCount = 0;
  const knownRules = new Set(["vegetarian", "vegan", "non-vegetarian"]);
  let hasCustomPreference = false;

  for (const reg of attending) {
    const prefs = (reg.dietaryPreferences || []).map((p) => normalizeText(p).toLowerCase());
    for (const pref of prefs) {
      if (pref && !knownRules.has(pref)) hasCustomPreference = true;
    }
    const wantsVeg = prefs.includes("vegetarian");
    const wantsVegan = prefs.includes("vegan");

    for (const dish of dishes) {
      const cls = (dish.dietaryClassification?.[0] || "").toLowerCase();
      if (wantsVeg && cls === "non-vegetarian") dietaryConflictCount += 1;
      if (wantsVegan && (cls === "vegetarian" || cls === "non-vegetarian")) dietaryConflictCount += 1;
      if ((wantsVeg || wantsVegan) && cls === "other / not specified") dietaryConflictCount += 1;
    }

    const allergySet = new Set((reg.allergies || []).map((a) => normalizeText(a).toLowerCase()).filter(Boolean));
    if (allergySet.size > 0) {
      for (const dish of dishes) {
        const dishTokens = [...(dish.ingredients || []), ...(dish.declaredAllergens || [])].map((t) =>
          normalizeText(t).toLowerCase()
        );
        if (dishTokens.some((tok) => allergySet.has(tok))) {
          allergenOverlapCount += 1;
        }
      }
    }
  }

  if (dietaryConflictCount > 0 || hasCustomPreference) {
    const msg =
      dietaryConflictCount > 0
        ? `${dietaryConflictCount} potential dietary preference overlap(s) or unspecified dish labels require HR review.`
        : "Custom dietary preferences present; manual HR review recommended.";
    findings.push(msg);
    alerts.push({
      alertId: nextMockId("alert"),
      type: "Dietary Review",
      message: msg,
      status: "Pending",
    });
  }

  if (allergenOverlapCount > 0) {
    const msg = `${allergenOverlapCount} declared allergen/ingredient overlap(s) detected. Review declarations carefully; food safety cannot be guaranteed.`;
    findings.push(msg);
    alerts.push({
      alertId: nextMockId("alert"),
      type: "Allergen Review",
      message: msg,
      status: "Pending",
    });
  }

  const nowTs = nextMonotonicUtcTimestamp(event.updatedAt);
  event.updatedAt = nowTs;

  const analysis = {
    analysisId: nextMockId("analysis"),
    eventId: event.eventId,
    analysedAt: nowTs,
    attendanceCount,
    totalEstimatedServings,
    categoryDistribution,
    findings,
    alerts,
    dataUpdatedAt: event._internal.dataUpdatedAt,
  };

  return analysis;
}

export const mockApi = {
  // 1. Public Event Details
  async getPublicEvent(eventId) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const event = db.events[eventId];
    if (!event || event.status === "Draft") {
      throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    }
    return {
      success: true,
      data: sanitizeEventForPublic(event),
    };
  },

  // 2. Submit Public Registration
  async submitPublicRegistration(eventId, payload) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const event = db.events[eventId];
    if (!event) {
      throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    }
    if (event.status !== "Open" || isDeadlineExpired(event.registrationDeadline)) {
      throwApiError(
        "The event is no longer accepting registrations.",
        409,
        ERROR_CODES.REGISTRATION_CLOSED
      );
    }

    const check = validateRegistrationInput(payload);
    if (!check.isValid) {
      const firstErr =
        Object.values(check.errors)[0] ||
        Object.values(check.dishErrors.find((d) => Object.keys(d).length > 0) || {})[0] ||
        "Invalid registration details.";
      throwApiError(firstErr, 400, ERROR_CODES.VALIDATION_ERROR);
    }

    if (
      payload.rsvpStatus === "Attending" &&
      typeof event.maxParticipants === "number" &&
      event._internal.attendanceCount >= event.maxParticipants
    ) {
      throwApiError(
        "This event has reached its maximum attending capacity.",
        409,
        ERROR_CODES.CAPACITY_FULL
      );
    }

    const ts = nextMonotonicUtcTimestamp(event.updatedAt);
    const registrationId = nextMockId("reg");

    const regRecord = {
      registrationId,
      eventId,
      employeeName: normalizeText(payload.employeeName),
      rsvpStatus: payload.rsvpStatus,
      bringingDish: Boolean(payload.bringingDish),
      dietaryPreferences: dedupeNormalizedTags(payload.dietaryPreferences || []),
      allergies: dedupeNormalizedTags(payload.allergies || []),
      createdAt: ts,
      updatedAt: ts,
    };
    if (normalizeText(payload.department || "")) {
      regRecord.department = normalizeText(payload.department);
    }
    if (normalizeText(payload.comments || "")) {
      regRecord.comments = normalizeText(payload.comments);
    }

    db.registrations[registrationId] = regRecord;

    const submittedDishes = Array.isArray(payload.dishes) ? payload.dishes : [];
    for (const dish of submittedDishes) {
      const dishId = nextMockId("dish");
      const dishRecord = {
        dishId,
        eventId,
        registrationId,
        dishName: normalizeText(dish.dishName),
        category: dish.category,
        ingredients: dedupeNormalizedTags(dish.ingredients),
        declaredAllergens: dedupeNormalizedTags(dish.declaredAllergens || []),
        estimatedServings: Number(dish.estimatedServings),
        dietaryClassification: [...dish.dietaryClassification],
        createdAt: ts,
        updatedAt: ts,
      };
      if (normalizeText(dish.notes || "")) {
        dishRecord.notes = normalizeText(dish.notes);
      }
      db.dishes[dishId] = dishRecord;
    }

    if (regRecord.rsvpStatus === "Attending") {
      event._internal.attendanceCount += 1;
    }
    event.updatedAt = ts;
    event._internal.dataUpdatedAt = ts;
    persistMockDb();

    return {
      success: true,
      message: "Registration submitted successfully.",
      data: { registrationId },
    };
  },

  // 3. Create Event
  async createEvent(payload) {
    await delay();
    assertNotFaulted();
    const check = validateEventInput(payload, { isEdit: false });
    if (!check.isValid) {
      throwApiError(Object.values(check.errors)[0], 400, ERROR_CODES.VALIDATION_ERROR);
    }

    const db = getMockDb();
    const eventId = nextMockId("event");
    const ts = nextMonotonicUtcTimestamp();

    const record = {
      eventId,
      eventName: normalizeText(payload.eventName),
      description: normalizeText(payload.description),
      eventDate: payload.eventDate,
      startTime: payload.startTime,
      endTime: payload.endTime,
      venue: normalizeText(payload.venue),
      registrationDeadline: payload.registrationDeadline,
      organiserName: normalizeText(payload.organiserName),
      organiserEmail: normalizeText(payload.organiserEmail),
      status: payload.status || "Draft",
      createdAt: ts,
      updatedAt: ts,
      _internal: {
        attendanceCount: 0,
        dataUpdatedAt: ts,
      },
    };
    if (normalizeText(payload.organiserPhone || "")) {
      record.organiserPhone = normalizeText(payload.organiserPhone);
    }
    if (payload.maxParticipants !== undefined && payload.maxParticipants !== null && payload.maxParticipants !== "") {
      record.maxParticipants = Number(payload.maxParticipants);
    }

    db.events[eventId] = record;
    persistMockDb();

    return {
      success: true,
      message: "Event created successfully.",
      data: { eventId },
    };
  },

  // 4. List Events
  async listEvents({ status, limit, nextToken } = {}) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    let list = Object.values(db.events);
    if (status) {
      list = list.filter((e) => e.status === status);
    }
    list.sort((a, b) => {
      if (b.eventDate !== a.eventDate) return b.eventDate.localeCompare(a.eventDate);
      return a.eventId.localeCompare(b.eventId);
    });
    const summaries = list.map((e) => ({
      eventId: e.eventId,
      eventName: e.eventName,
      eventDate: e.eventDate,
      status: e.status,
    }));
    const paged = paginateItems(summaries, { limit, nextToken });
    return { success: true, ...paged };
  },

  // 5. Retrieve Event Details
  async getEventDetails(eventId) {
    await delay();
    assertNotFaulted();
    const event = getMockDb().events[eventId];
    if (!event) {
      throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    }
    return { success: true, data: sanitizeEventForHr(event) };
  },

  // 6. Update Event
  async updateEvent(eventId, payload) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const event = db.events[eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    if (event.status === "Completed") {
      throwApiError("Completed events are read-only.", 409, ERROR_CODES.EVENT_LOCKED);
    }

    const writableKeys = new Set([
      "eventName",
      "description",
      "eventDate",
      "startTime",
      "endTime",
      "venue",
      "registrationDeadline",
      "organiserName",
      "organiserEmail",
      "organiserPhone",
      "maxParticipants",
    ]);
    const keys = Object.keys(payload || {});
    if (keys.length === 0) {
      throwApiError("At least one writable field must be provided.", 400, ERROR_CODES.VALIDATION_ERROR);
    }
    for (const key of keys) {
      if (key === "status") {
        throwApiError("Use the status endpoint to change event status.", 400, ERROR_CODES.VALIDATION_ERROR);
      }
      if (!writableKeys.has(key)) {
        throwApiError(`Field '${key}' cannot be modified.`, 400, ERROR_CODES.VALIDATION_ERROR);
      }
      if (payload[key] === null && key !== "organiserPhone" && key !== "maxParticipants") {
        throwApiError(`Field '${key}' cannot be null.`, 400, ERROR_CODES.VALIDATION_ERROR);
      }
    }

    const merged = { ...sanitizeEventForHr(event) };
    for (const [key, val] of Object.entries(payload || {})) {
      if (val === null && (key === "organiserPhone" || key === "maxParticipants")) {
        delete merged[key];
      } else {
        merged[key] = val;
      }
    }

    const check = validateEventInput(merged, {
      isEdit: true,
      currentStatus: event.status,
      previousDeadlineUtc: event.registrationDeadline,
      confirmedAttendance: event._internal.attendanceCount,
    });
    if (!check.isValid) {
      const msg = Object.values(check.errors)[0];
      if (check.errors.maxParticipants && Number(merged.maxParticipants) < event._internal.attendanceCount) {
        throwApiError(msg, 409, ERROR_CODES.CAPACITY_FULL);
      }
      throwApiError(msg, 400, ERROR_CODES.VALIDATION_ERROR);
    }

    const ts = nextMonotonicUtcTimestamp(event.updatedAt);
    db.events[eventId] = {
      ...merged,
      eventName: normalizeText(merged.eventName),
      description: normalizeText(merged.description),
      venue: normalizeText(merged.venue),
      organiserName: normalizeText(merged.organiserName),
      organiserEmail: normalizeText(merged.organiserEmail),
      updatedAt: ts,
      _internal: event._internal,
    };
    if (merged.organiserPhone) {
      db.events[eventId].organiserPhone = normalizeText(merged.organiserPhone);
    } else {
      delete db.events[eventId].organiserPhone;
    }
    if (merged.maxParticipants !== undefined && merged.maxParticipants !== null && merged.maxParticipants !== "") {
      db.events[eventId].maxParticipants = Number(merged.maxParticipants);
    } else {
      delete db.events[eventId].maxParticipants;
    }
    persistMockDb();

    return {
      success: true,
      message: "Event updated successfully.",
      data: sanitizeEventForHr(db.events[eventId]),
    };
  },

  // 7. Update Event Status
  async updateEventStatus(eventId, nextStatus) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const event = db.events[eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);

    const allowed = ALLOWED_STATUS_TRANSITIONS[event.status] || [];
    if (!allowed.includes(nextStatus)) {
      throwApiError(
        `Cannot transition event from ${event.status} to ${nextStatus}.`,
        409,
        ERROR_CODES.INVALID_TRANSITION
      );
    }
    if (nextStatus === "Open" && isDeadlineExpired(event.registrationDeadline)) {
      throwApiError(
        "Update the registration deadline to a future time before opening.",
        400,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    if (nextStatus === "Completed" && !hasEventEnded(event.eventDate, event.endTime)) {
      throwApiError(
        "An event can only be marked Completed after its end time has passed.",
        409,
        ERROR_CODES.INVALID_TRANSITION
      );
    }

    const ts = nextMonotonicUtcTimestamp(event.updatedAt);
    event.status = nextStatus;
    event.updatedAt = ts;
    persistMockDb();

    return {
      success: true,
      message: `Event status updated to ${nextStatus}.`,
      data: sanitizeEventForHr(event),
    };
  },

  // 8. Delete Event
  async deleteEvent(eventId) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const event = db.events[eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    if (event.status !== "Draft" && event.status !== "Closed") {
      throwApiError(
        "Only Draft or Closed events can be deleted. Close the event first.",
        409,
        ERROR_CODES.EVENT_LOCKED
      );
    }

    delete db.events[eventId];
    for (const [id, r] of Object.entries(db.registrations)) {
      if (r.eventId === eventId) delete db.registrations[id];
    }
    for (const [id, d] of Object.entries(db.dishes)) {
      if (d.eventId === eventId) delete db.dishes[id];
    }
    for (const [id, a] of Object.entries(db.analyses)) {
      if (a.eventId === eventId) delete db.analyses[id];
    }
    persistMockDb();

    return {
      success: true,
      message: "Event deleted successfully.",
      data: { eventId },
    };
  },

  // 9. List Event Registrations
  async listEventRegistrations(eventId, { limit, nextToken } = {}) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    if (!db.events[eventId]) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);

    const regs = Object.values(db.registrations)
      .filter((r) => r.eventId === eventId)
      .sort((a, b) => {
        if (b.createdAt !== a.createdAt) return b.createdAt.localeCompare(a.createdAt);
        return a.registrationId.localeCompare(b.registrationId);
      });

    const paged = paginateItems(regs, { limit, nextToken });
    return { success: true, ...paged };
  },

  // 10. Update Registration
  async updateRegistration(registrationId, payload) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const reg = db.registrations[registrationId];
    if (!reg) throwApiError("Registration not found.", 404, ERROR_CODES.REGISTRATION_NOT_FOUND);

    const event = db.events[reg.eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    if (event.status === "Completed") {
      throwApiError("Completed events are read-only.", 409, ERROR_CODES.EVENT_LOCKED);
    }

    const childDishes = Object.values(db.dishes).filter((d) => d.registrationId === registrationId);
    const merged = { ...reg };
    for (const [key, val] of Object.entries(payload || {})) {
      if (val === null && (key === "department" || key === "comments")) {
        delete merged[key];
      } else {
        merged[key] = val;
      }
    }

    if ((merged.rsvpStatus === "Not Attending" || merged.bringingDish === false) && childDishes.length > 0) {
      throwApiError(
        "Delete attached dishes before declining attendance or removing dish intent.",
        409,
        ERROR_CODES.DISHES_EXIST
      );
    }

    const check = validateRegistrationInput({ ...merged, dishes: [] });
    if (!check.isValid) {
      throwApiError(Object.values(check.errors)[0], 400, ERROR_CODES.VALIDATION_ERROR);
    }

    const wasAttending = reg.rsvpStatus === "Attending";
    const willAttend = merged.rsvpStatus === "Attending";
    if (!wasAttending && willAttend && typeof event.maxParticipants === "number") {
      if (event._internal.attendanceCount >= event.maxParticipants) {
        throwApiError("Cannot mark Attending: event is at full capacity.", 409, ERROR_CODES.CAPACITY_FULL);
      }
    }

    const ts = nextMonotonicUtcTimestamp(event.updatedAt);
    const updated = {
      ...merged,
      employeeName: normalizeText(merged.employeeName),
      dietaryPreferences: dedupeNormalizedTags(merged.dietaryPreferences || []),
      allergies: dedupeNormalizedTags(merged.allergies || []),
      updatedAt: ts,
    };
    if (merged.department) updated.department = normalizeText(merged.department);
    else delete updated.department;
    if (merged.comments) updated.comments = normalizeText(merged.comments);
    else delete updated.comments;

    db.registrations[registrationId] = updated;
    if (!wasAttending && willAttend) event._internal.attendanceCount += 1;
    if (wasAttending && !willAttend) event._internal.attendanceCount = Math.max(0, event._internal.attendanceCount - 1);
    event.updatedAt = ts;
    event._internal.dataUpdatedAt = ts;
    persistMockDb();

    return {
      success: true,
      message: "Registration updated successfully.",
      data: updated,
    };
  },

  // 11. Delete Registration
  async deleteRegistration(registrationId) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const reg = db.registrations[registrationId];
    if (!reg) throwApiError("Registration not found.", 404, ERROR_CODES.REGISTRATION_NOT_FOUND);
    const event = db.events[reg.eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    if (event.status === "Completed") {
      throwApiError("Completed events are read-only.", 409, ERROR_CODES.EVENT_LOCKED);
    }

    delete db.registrations[registrationId];
    for (const [dishId, dish] of Object.entries(db.dishes)) {
      if (dish.registrationId === registrationId) delete db.dishes[dishId];
    }
    if (reg.rsvpStatus === "Attending") {
      event._internal.attendanceCount = Math.max(0, event._internal.attendanceCount - 1);
    }
    const ts = nextMonotonicUtcTimestamp(event.updatedAt);
    event.updatedAt = ts;
    event._internal.dataUpdatedAt = ts;
    persistMockDb();

    return {
      success: true,
      message: "Registration deleted successfully.",
      data: { registrationId },
    };
  },

  // 12. List Event Dishes
  async listEventDishes(eventId, { limit, nextToken } = {}) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    if (!db.events[eventId]) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);

    const dishes = Object.values(db.dishes)
      .filter((d) => d.eventId === eventId)
      .sort((a, b) => {
        if (b.createdAt !== a.createdAt) return b.createdAt.localeCompare(a.createdAt);
        return a.dishId.localeCompare(b.dishId);
      });

    const paged = paginateItems(dishes, { limit, nextToken });
    return { success: true, ...paged };
  },

  // 13. Update Dish
  async updateDish(dishId, payload) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const dish = db.dishes[dishId];
    if (!dish) throwApiError("Dish not found.", 404, ERROR_CODES.DISH_NOT_FOUND);
    const event = db.events[dish.eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    if (event.status === "Completed") {
      throwApiError("Completed events are read-only.", 409, ERROR_CODES.EVENT_LOCKED);
    }

    const merged = { ...dish };
    for (const [key, val] of Object.entries(payload || {})) {
      if (val === null && key === "notes") delete merged.notes;
      else merged[key] = val;
    }

    const check = validateDishInput(merged);
    if (!check.isValid) {
      throwApiError(Object.values(check.errors)[0], 400, ERROR_CODES.VALIDATION_ERROR);
    }

    const ts = nextMonotonicUtcTimestamp(event.updatedAt);
    const updated = {
      ...merged,
      dishName: normalizeText(merged.dishName),
      ingredients: dedupeNormalizedTags(merged.ingredients),
      declaredAllergens: dedupeNormalizedTags(merged.declaredAllergens || []),
      estimatedServings: Number(merged.estimatedServings),
      updatedAt: ts,
    };
    if (merged.notes) updated.notes = normalizeText(merged.notes);
    else delete updated.notes;

    db.dishes[dishId] = updated;
    event.updatedAt = ts;
    event._internal.dataUpdatedAt = ts;
    persistMockDb();

    return {
      success: true,
      message: "Dish updated successfully.",
      data: updated,
    };
  },

  // 14. Delete Dish
  async deleteDish(dishId) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const dish = db.dishes[dishId];
    if (!dish) throwApiError("Dish not found.", 404, ERROR_CODES.DISH_NOT_FOUND);
    const event = db.events[dish.eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    if (event.status === "Completed") {
      throwApiError("Completed events are read-only.", 409, ERROR_CODES.EVENT_LOCKED);
    }

    delete db.dishes[dishId];
    const ts = nextMonotonicUtcTimestamp(event.updatedAt);
    event.updatedAt = ts;
    event._internal.dataUpdatedAt = ts;
    persistMockDb();

    return {
      success: true,
      message: "Dish deleted successfully.",
      data: { dishId },
    };
  },

  // 15. Analyse Event
  async analyseEvent(eventId) {
    await delay(240);
    assertNotFaulted();
    const db = getMockDb();
    const event = db.events[eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    if (event.status !== "Open" && event.status !== "Closed") {
      throwApiError(
        `Analysis can only be run for Open or Closed events (current status: ${event.status}).`,
        409,
        ERROR_CODES.EVENT_LOCKED
      );
    }

    const regs = Object.values(db.registrations).filter((r) => r.eventId === eventId);
    const dishes = Object.values(db.dishes).filter((d) => d.eventId === eventId);
    const record = runDeterministicAnalysis(event, regs, dishes);
    db.analyses[record.analysisId] = record;
    persistMockDb();

    return {
      success: true,
      message: "Event analysis completed.",
      data: { ...record, isOutdated: false },
    };
  },

  // 16. Retrieve Latest Analysis
  async getLatestAnalysis(eventId) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const event = db.events[eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);

    const runs = Object.values(db.analyses)
      .filter((a) => a.eventId === eventId)
      .sort((a, b) => b.analysedAt.localeCompare(a.analysedAt));

    if (runs.length === 0) {
      return { success: true, data: null };
    }

    const latest = runs[0];
    return {
      success: true,
      data: {
        ...latest,
        isOutdated: latest.dataUpdatedAt !== event._internal.dataUpdatedAt,
      },
    };
  },

  // 17. Retrieve Analysis History
  async listAnalysisHistory(eventId, { limit, nextToken } = {}) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const event = db.events[eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);

    const runs = Object.values(db.analyses)
      .filter((a) => a.eventId === eventId)
      .sort((a, b) => {
        if (b.analysedAt !== a.analysedAt) return b.analysedAt.localeCompare(a.analysedAt);
        return a.analysisId.localeCompare(b.analysisId);
      })
      .map((run) => ({
        ...run,
        isOutdated: run.dataUpdatedAt !== event._internal.dataUpdatedAt,
      }));

    const paged = paginateItems(runs, { limit, nextToken });
    return { success: true, ...paged };
  },

  // 18. Update Alert Status
  async updateAlertStatus(eventId, alertId, status) {
    await delay();
    assertNotFaulted();
    const db = getMockDb();
    const event = db.events[eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);
    if (event.status !== "Open" && event.status !== "Closed") {
      throwApiError("Alerts cannot be updated in this event status.", 409, ERROR_CODES.EVENT_LOCKED);
    }
    if (!WRITABLE_ALERT_STATUSES.includes(status)) {
      throwApiError(
        "Alert status must be Reviewed, Resolved, or Ignored.",
        400,
        ERROR_CODES.VALIDATION_ERROR
      );
    }

    const eventRuns = Object.values(db.analyses).filter((a) => a.eventId === eventId);
    for (const run of eventRuns) {
      const targetAlert = (run.alerts || []).find((a) => a.alertId === alertId);
      if (targetAlert) {
        targetAlert.status = status;
        event.updatedAt = nextMonotonicUtcTimestamp(event.updatedAt);
        persistMockDb();
        return {
          success: true,
          message: "Alert status updated.",
          data: { ...targetAlert },
        };
      }
    }

    throwApiError("Alert not found for this event.", 404, ERROR_CODES.ALERT_NOT_FOUND);
  },

  // 19. Ask Gemini About an Event
  async askAssistant(eventId, question) {
    await delay(280);
    assertNotFaulted({ isAssistant: true });
    const qError = validateAssistantQuestion(question);
    if (qError) {
      throwApiError(qError, 400, ERROR_CODES.VALIDATION_ERROR);
    }

    const db = getMockDb();
    const event = db.events[eventId];
    if (!event) throwApiError("Event not found.", 404, ERROR_CODES.EVENT_NOT_FOUND);

    const lower = question.toLowerCase();
    if (
      /\b(who|whose|name|names|email|emails|phone|contact|attendee list|employee list|rahul|ananya|sam|kavya|dev|priya|arjun|neha|rohan|sana|vikram)\b/.test(
        lower
      )
    ) {
      throwApiError(
        "Questions requesting identifiable employee information cannot be answered by the assistant.",
        400,
        ERROR_CODES.VALIDATION_ERROR
      );
    }

    const runs = Object.values(db.analyses)
      .filter((a) => a.eventId === eventId)
      .sort((a, b) => b.analysedAt.localeCompare(a.analysedAt));

    if (runs.length === 0) {
      return {
        success: true,
        data: {
          answer:
            "No Python analysis has been run for this event yet. Please click 'Analyse Event' first so I can explain verified category counts, serving estimates, and review alerts.",
        },
      };
    }

    const latest = runs[0];
    const isOutdated = latest.dataUpdatedAt !== event._internal.dataUpdatedAt;
    const staleNote = isOutdated
      ? "Note: Stored analysis results are currently outdated because registrations or dishes changed after the last run. Re-run Analyse Event for updated figures.\n\n"
      : "";

    const missingCats = FOOD_CATEGORIES.filter((c) => (latest.categoryDistribution?.[c] || 0) === 0);
    const totalDishes = Object.values(latest.categoryDistribution || {}).reduce(
      (sum, count) => sum + (Number(count) || 0),
      0
    );
    const underrepresentedCats = FOOD_CATEGORIES.filter(
      (c) => (latest.categoryDistribution?.[c] || 0) > 0 && latest.categoryDistribution[c] * 12 < totalDishes
    );
    const pendingAlerts = (latest.alerts || []).filter((a) => a.status === "Pending");

    let answerBody = "";
    if (lower.includes("enough") || lower.includes("serving")) {
      answerBody = `In the latest analysis, there are ${latest.totalEstimatedServings} estimated servings across ${latest.attendanceCount} confirmed attending participants. Remember that serving counts are employee estimates and assume roughly one serving per attendee.`;
    } else if (
      lower.includes("category") ||
      lower.includes("categories") ||
      lower.includes("missing") ||
      lower.includes("under") ||
      lower.includes("balanc")
    ) {
      const gapParts = [];
      if (missingCats.length > 0) gapParts.push(`Missing categories (0 dishes): ${missingCats.join(", ")}.`);
      if (underrepresentedCats.length > 0)
        gapParts.push(`Underrepresented categories: ${underrepresentedCats.join(", ")}.`);
      answerBody =
        gapParts.length > 0
          ? `${gapParts.join(" ")} You may encourage volunteers in those categories.`
          : "All six supported food categories currently have balanced representation in the analysed snapshot.";
    } else if (lower.includes("similar") || lower.includes("duplicate")) {
      const simFinding = (latest.findings || []).find((f) => f.toLowerCase().includes("similar"));
      answerBody = simFinding
        ? `${simFinding} As an advisory check, HR can review the Dishes tab before asking volunteers to adjust.`
        : "No similar dish name pairs were flagged in the latest analysed snapshot.";
    } else if (lower.includes("allerg") || lower.includes("diet") || lower.includes("conflict")) {
      answerBody =
        "The analysis flags potential dietary and declared allergen overlaps strictly from self-reported tags. Always confirm ingredients directly with contributors, as Office Feast cannot guarantee food safety or absence of cross-contamination.";
    } else if (lower.includes("review") || lower.includes("priorit") || lower.includes("improv")) {
      answerBody = `There are ${pendingAlerts.length} pending alert(s) and ${missingCats.length} missing food categories in the latest snapshot (${latest.attendanceCount} confirmed attendees, ${latest.totalEstimatedServings} estimated servings). Consider reviewing pending dietary/allergen alerts first and encouraging volunteers for empty categories.`;
    } else {
      answerBody = `Event overview (${event.eventName}): ${latest.attendanceCount} confirmed attendees, ${totalDishes} analysed dishes, and ${latest.totalEstimatedServings} estimated servings. Key findings: ${latest.findings.join(" ")}`;
    }

    return {
      success: true,
      data: {
        answer: `${staleNote}${answerBody}`,
      },
    };
  },
};
