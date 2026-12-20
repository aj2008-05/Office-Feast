import {
  ALLOWED_STATUS_TRANSITIONS,
  DIETARY_CLASSIFICATIONS,
  EVENT_STATUSES,
  FOOD_CATEGORIES,
  RSVP_STATUSES,
  VALIDATION_LIMITS,
} from "../config/constants.js";
import {
  dedupeNormalizedTags,
  hasEventEnded,
  isDeadlineExpired,
  isValidCalendarDate,
  isValidClockTime,
  normalizeText,
  toUtcIsoFromIst,
} from "./formatters.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email) {
  const cleaned = normalizeText(email);
  return (
    cleaned.length > 0 &&
    cleaned.length <= VALIDATION_LIMITS.MAX_SHORT_TEXT &&
    EMAIL_REGEX.test(cleaned)
  );
}

export function isPositiveBoundedInt(value) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= VALIDATION_LIMITS.MAX_POSITIVE_INT
  );
}

export function exceedsRequestByteLimit(payload) {
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  return encoded.length > VALIDATION_LIMITS.MAX_REQUEST_BYTES;
}

function validateTagList(rawTags, fieldLabel, { required = false } = {}) {
  if (rawTags === undefined || rawTags === null) {
    return required ? `${fieldLabel} must include at least one item.` : null;
  }
  if (!Array.isArray(rawTags)) {
    return `${fieldLabel} must be a list of tags.`;
  }
  const cleaned = dedupeNormalizedTags(rawTags);
  if (required && cleaned.length === 0) {
    return `Add at least one entry for ${fieldLabel.toLowerCase()}.`;
  }
  if (cleaned.length > VALIDATION_LIMITS.MAX_LIST_ITEMS) {
    return `${fieldLabel} can contain at most ${VALIDATION_LIMITS.MAX_LIST_ITEMS} items.`;
  }
  for (const tag of cleaned) {
    if (tag.length > VALIDATION_LIMITS.MAX_TAG_LENGTH) {
      return `Each ${fieldLabel.toLowerCase()} entry must be ${VALIDATION_LIMITS.MAX_TAG_LENGTH} characters or less.`;
    }
  }
  return null;
}

/**
 * Validates event creation or editing inputs against PROJECT_SPEC §4.1-4.2 and API_CONTRACT §4.4 & §11.
 * For edits on an Open event, a future deadline is required when changing the deadline.
 */
export function validateEventInput(
  input,
  {
    isEdit = false,
    currentStatus = "Draft",
    previousDeadlineUtc = null,
    confirmedAttendance = 0,
    nowMs = Date.now(),
  } = {}
) {
  const errors = {};
  const eventName = normalizeText(input.eventName);
  const description = normalizeText(input.description);
  const venue = normalizeText(input.venue);
  const organiserName = normalizeText(input.organiserName);
  const organiserEmail = normalizeText(input.organiserEmail);
  const organiserPhone = normalizeText(input.organiserPhone || "");

  if (!eventName) errors.eventName = "Event name is required.";
  else if (eventName.length > VALIDATION_LIMITS.MAX_SHORT_TEXT) {
    errors.eventName = `Event name cannot exceed ${VALIDATION_LIMITS.MAX_SHORT_TEXT} characters.`;
  }

  if (!description) errors.description = "Event description is required.";
  else if (description.length > VALIDATION_LIMITS.MAX_LONG_TEXT) {
    errors.description = `Description cannot exceed ${VALIDATION_LIMITS.MAX_LONG_TEXT} characters.`;
  }

  if (!isValidCalendarDate(input.eventDate)) {
    errors.eventDate = "Enter a valid calendar date (YYYY-MM-DD).";
  }

  if (!isValidClockTime(input.startTime)) {
    errors.startTime = "Enter a valid 24-hour start time (HH:mm IST).";
  }

  if (!isValidClockTime(input.endTime)) {
    errors.endTime = "Enter a valid 24-hour end time (HH:mm IST).";
  }

  if (
    isValidClockTime(input.startTime) &&
    isValidClockTime(input.endTime) &&
    input.startTime >= input.endTime
  ) {
    errors.endTime = "End time must be after start time on the same day.";
  }

  if (!venue) errors.venue = "Venue is required.";
  else if (venue.length > VALIDATION_LIMITS.MAX_SHORT_TEXT) {
    errors.venue = `Venue cannot exceed ${VALIDATION_LIMITS.MAX_SHORT_TEXT} characters.`;
  }

  const deadlineUtc =
    input.registrationDeadline ||
    (input.deadlineDate && input.deadlineTime
      ? toUtcIsoFromIst(input.deadlineDate, input.deadlineTime)
      : null);

  if (!deadlineUtc || Number.isNaN(Date.parse(deadlineUtc))) {
    errors.registrationDeadline = "Enter a valid registration deadline date and time (IST).";
  } else {
    const deadlineMs = Date.parse(deadlineUtc);
    const eventStartUtc = toUtcIsoFromIst(input.eventDate, input.startTime);
    if (eventStartUtc && deadlineMs >= Date.parse(eventStartUtc)) {
      errors.registrationDeadline = "Registration deadline must precede the event start time.";
    }
    const targetStatus = isEdit ? currentStatus : input.status || "Draft";
    const deadlineChanged = !previousDeadlineUtc || deadlineUtc !== previousDeadlineUtc;
    if (targetStatus === "Open" && (!isEdit || deadlineChanged) && deadlineMs <= nowMs) {
      errors.registrationDeadline = "Open events require a registration deadline in the future.";
    }
  }

  if (!organiserName) errors.organiserName = "Organiser name is required.";
  else if (organiserName.length > VALIDATION_LIMITS.MAX_SHORT_TEXT) {
    errors.organiserName = `Organiser name cannot exceed ${VALIDATION_LIMITS.MAX_SHORT_TEXT} characters.`;
  }

  if (!organiserEmail) errors.organiserEmail = "Organiser email is required.";
  else if (!isValidEmail(organiserEmail)) {
    errors.organiserEmail = "Enter a valid organiser email address.";
  }

  if (organiserPhone && organiserPhone.length > VALIDATION_LIMITS.MAX_SHORT_TEXT) {
    errors.organiserPhone = `Phone number cannot exceed ${VALIDATION_LIMITS.MAX_SHORT_TEXT} characters.`;
  }

  if (input.maxParticipants !== undefined && input.maxParticipants !== null && input.maxParticipants !== "") {
    const parsedMax = Number(input.maxParticipants);
    if (!isPositiveBoundedInt(parsedMax)) {
      errors.maxParticipants = `Maximum participants must be a whole number between 1 and ${VALIDATION_LIMITS.MAX_POSITIVE_INT.toLocaleString()}.`;
    } else if (parsedMax < confirmedAttendance) {
      errors.maxParticipants = `Maximum participants cannot be below current confirmed attendance (${confirmedAttendance}).`;
    }
  }

  if (!isEdit && input.status !== undefined) {
    if (!EVENT_STATUSES.includes(input.status) || !["Draft", "Open"].includes(input.status)) {
      errors.status = "New events can only start in Draft or Open status.";
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Computes exact lifecycle, editing, and deletion eligibility for an event per PROJECT_SPEC §4.2.
 */
export function getEventTransitionEligibility(event, nowMs = Date.now()) {
  if (!event) {
    return {
      canEdit: false,
      canDelete: false,
      canOpen: false,
      canClose: false,
      canReopen: false,
      canComplete: false,
      isCompleted: false,
      deadlineExpired: false,
      eventEnded: false,
      openBlockedReason: "",
      completeBlockedReason: "",
      deleteBlockedReason: "",
    };
  }

  const deadlineExpired = isDeadlineExpired(event.registrationDeadline, nowMs);
  const eventEnded = hasEventEnded(event.eventDate, event.endTime, nowMs);
  const status = event.status;

  const isCompleted = status === "Completed";
  const canEdit = status === "Draft" || status === "Open" || status === "Closed";
  const canDelete = status === "Draft" || status === "Closed";
  const canOpen = status === "Draft" && !deadlineExpired;
  const canClose = status === "Open";
  const canReopen = status === "Closed" && !deadlineExpired;
  const canComplete = status === "Closed" && eventEnded;

  const openBlockedReason =
    (status === "Draft" || status === "Closed") && deadlineExpired
      ? "Update the registration deadline to a future IST date and time before opening."
      : "";

  const completeBlockedReason =
    status === "Closed" && !eventEnded
      ? "Events can be marked Completed only once their scheduled end time (IST) has passed."
      : "";

  const deleteBlockedReason =
    status === "Open"
      ? "Close registration before deleting an Open event."
      : status === "Completed"
        ? "Completed events are read-only archives and cannot be deleted."
        : "";

  return {
    canEdit,
    canDelete,
    canOpen,
    canClose,
    canReopen,
    canComplete,
    isCompleted,
    deadlineExpired,
    eventEnded,
    openBlockedReason,
    completeBlockedReason,
    deleteBlockedReason,
  };
}

/**
 * Validates a single dish submission according to PROJECT_SPEC §5.3 & API_CONTRACT §11.
 */
export function validateDishInput(dish) {
  const errors = {};
  const dishName = normalizeText(dish.dishName);
  const notes = normalizeText(dish.notes || "");
  const servings = Number(dish.estimatedServings);

  if (!dishName) errors.dishName = "Dish name is required.";
  else if (dishName.length > VALIDATION_LIMITS.MAX_SHORT_TEXT) {
    errors.dishName = `Dish name cannot exceed ${VALIDATION_LIMITS.MAX_SHORT_TEXT} characters.`;
  }

  if (!FOOD_CATEGORIES.includes(dish.category)) {
    errors.category = "Select one of the six supported food categories.";
  }

  if (!isPositiveBoundedInt(servings)) {
    errors.estimatedServings = "Estimated servings must be a positive whole number.";
  }

  if (
    !Array.isArray(dish.dietaryClassification) ||
    dish.dietaryClassification.length !== 1 ||
    !DIETARY_CLASSIFICATIONS.includes(dish.dietaryClassification[0])
  ) {
    errors.dietaryClassification = "Select exactly one dietary classification.";
  }

  const ingredientsError = validateTagList(dish.ingredients, "Ingredients", { required: true });
  if (ingredientsError) errors.ingredients = ingredientsError;

  const allergensError = validateTagList(dish.declaredAllergens, "Declared allergens", {
    required: false,
  });
  if (allergensError) errors.declaredAllergens = allergensError;

  if (notes.length > VALIDATION_LIMITS.MAX_LONG_TEXT) {
    errors.notes = `Notes cannot exceed ${VALIDATION_LIMITS.MAX_LONG_TEXT} characters.`;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates public employee registration + optional dishes payload.
 */
export function validateRegistrationInput(input) {
  const errors = {};
  const dishErrors = [];

  const employeeName = normalizeText(input.employeeName);
  const department = normalizeText(input.department || "");
  const comments = normalizeText(input.comments || "");

  if (!employeeName) errors.employeeName = "Your name is required.";
  else if (employeeName.length > VALIDATION_LIMITS.MAX_SHORT_TEXT) {
    errors.employeeName = `Name cannot exceed ${VALIDATION_LIMITS.MAX_SHORT_TEXT} characters.`;
  }

  if (department.length > VALIDATION_LIMITS.MAX_SHORT_TEXT) {
    errors.department = `Department cannot exceed ${VALIDATION_LIMITS.MAX_SHORT_TEXT} characters.`;
  }

  if (!RSVP_STATUSES.includes(input.rsvpStatus)) {
    errors.rsvpStatus = "Select whether you are Attending or Not Attending.";
  }

  if (input.rsvpStatus === "Not Attending") {
    if (input.bringingDish) {
      errors.bringingDish = "Employees not attending cannot bring a dish.";
    }
    if (Array.isArray(input.dishes) && input.dishes.length > 0) {
      errors.dishes = "Remove dish entries when selecting Not Attending.";
    }
  }

  if (!input.bringingDish && Array.isArray(input.dishes) && input.dishes.length > 0) {
    errors.dishes = "Dish entries cannot be submitted when not bringing food.";
  }

  const prefError = validateTagList(input.dietaryPreferences, "Dietary preferences");
  if (prefError) errors.dietaryPreferences = prefError;

  const allergyError = validateTagList(input.allergies, "Allergies");
  if (allergyError) errors.allergies = allergyError;

  if (comments.length > VALIDATION_LIMITS.MAX_LONG_TEXT) {
    errors.comments = `Comments cannot exceed ${VALIDATION_LIMITS.MAX_LONG_TEXT} characters.`;
  }

  const dishes = Array.isArray(input.dishes) ? input.dishes : [];
  if (dishes.length > VALIDATION_LIMITS.MAX_DISHES_PER_REGISTRATION) {
    errors.dishes = `You can submit at most ${VALIDATION_LIMITS.MAX_DISHES_PER_REGISTRATION} dishes per registration.`;
  }

  dishes.forEach((dish, index) => {
    const result = validateDishInput(dish);
    dishErrors[index] = result.errors;
  });

  const hasDishErrors = dishErrors.some((entry) => Object.keys(entry).length > 0);

  return {
    isValid: Object.keys(errors).length === 0 && !hasDishErrors,
    errors,
    dishErrors,
  };
}

export function validateAssistantQuestion(question) {
  const cleaned = normalizeText(question);
  if (!cleaned) return "Enter a question for the event assistant.";
  if (cleaned.length > VALIDATION_LIMITS.MAX_LONG_TEXT) {
    return `Question cannot exceed ${VALIDATION_LIMITS.MAX_LONG_TEXT} characters.`;
  }
  return null;
}

export function isValidStatusTransition(currentStatus, nextStatus) {
  const allowed = ALLOWED_STATUS_TRANSITIONS[currentStatus] || [];
  return allowed.includes(nextStatus);
}
