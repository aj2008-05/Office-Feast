export const OFFICE_TIMEZONE = "Asia/Kolkata";
export const OFFICE_TIMEZONE_LABEL = "IST";

export const EVENT_STATUSES = ["Draft", "Open", "Closed", "Completed"];

export const ALLOWED_STATUS_TRANSITIONS = {
  Draft: ["Open"],
  Open: ["Closed"],
  Closed: ["Open", "Completed"],
  Completed: [],
};

export const RSVP_STATUSES = ["Attending", "Not Attending"];

export const FOOD_CATEGORIES = [
  "Starters",
  "Main Course",
  "Rice and Breads",
  "Desserts",
  "Beverages",
  "Snacks",
];

export const CATEGORY_COLORS = {
  Starters: "#0D9488",
  "Main Course": "#B45309",
  "Rice and Breads": "#CA8A04",
  Desserts: "#BE185D",
  Beverages: "#0369A1",
  Snacks: "#4D7C0F",
};

export const DIETARY_CLASSIFICATIONS = [
  "Vegetarian",
  "Non-vegetarian",
  "Vegan",
  "Other / Not specified",
];

export const DIETARY_PREFERENCE_SUGGESTIONS = [
  "Vegetarian",
  "Vegan",
  "Non-vegetarian",
  "Jain",
  "Halal",
  "Gluten-Free",
  "Dairy-Free",
  "Nut-Free",
];

export const ALLERGEN_SUGGESTIONS = [
  "Peanuts",
  "Tree Nuts",
  "Milk",
  "Dairy",
  "Eggs",
  "Wheat",
  "Gluten",
  "Soy",
  "Sesame",
  "Shellfish",
  "Fish",
  "Mustard",
];

export const INGREDIENT_SUGGESTIONS = [
  "Paneer",
  "Tomato",
  "Butter",
  "Cream",
  "Rice",
  "Wheat Flour",
  "Chickpeas",
  "Lentils",
  "Peanuts",
  "Cashews",
  "Milk",
  "Sugar",
];

export const ALERT_STATUSES = ["Pending", "Reviewed", "Resolved", "Ignored"];

export const WRITABLE_ALERT_STATUSES = ["Reviewed", "Resolved", "Ignored"];

export const ALERT_TYPES = [
  "Category Imbalance",
  "Similar Dishes",
  "Serving Estimate",
  "Dietary Review",
  "Allergen Review",
];

export const VALIDATION_LIMITS = {
  MAX_DISHES_PER_REGISTRATION: 10,
  MAX_LIST_ITEMS: 30,
  MAX_TAG_LENGTH: 100,
  MAX_SHORT_TEXT: 254,
  MAX_LONG_TEXT: 2000,
  MAX_POSITIVE_INT: 1000000,
  MAX_REQUEST_BYTES: 65536,
  DEFAULT_PAGE_LIMIT: 25,
  MAX_PAGE_LIMIT: 100,
};

export const ERROR_CODES = {
  INVALID_PAGE_TOKEN: "INVALID_PAGE_TOKEN",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  EVENT_NOT_FOUND: "EVENT_NOT_FOUND",
  REGISTRATION_NOT_FOUND: "REGISTRATION_NOT_FOUND",
  DISH_NOT_FOUND: "DISH_NOT_FOUND",
  ALERT_NOT_FOUND: "ALERT_NOT_FOUND",
  REGISTRATION_CLOSED: "REGISTRATION_CLOSED",
  CAPACITY_FULL: "CAPACITY_FULL",
  DISHES_EXIST: "DISHES_EXIST",
  INVALID_TRANSITION: "INVALID_TRANSITION",
  EVENT_LOCKED: "EVENT_LOCKED",
  DATA_CHANGED: "DATA_CHANGED",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
};

export const CSV_COLUMNS = [
  "eventId",
  "eventName",
  "registrationId",
  "employeeName",
  "department",
  "rsvpStatus",
  "bringingDish",
  "dishId",
  "dishName",
  "category",
  "estimatedServings",
];

export const ASSISTANT_SUGGESTED_QUESTIONS = [
  "Do we have enough food for the expected attendance?",
  "Which food categories are missing or underrepresented?",
  "Are there any potential dietary or allergen review flags?",
  "Are too many participants bringing similar dishes?",
  "What should HR prioritise before the event?",
];

export const FOOD_SAFETY_DISCLAIMER =
  "Dietary and allergen findings rely strictly on self-declared information. Office Feast cannot verify hidden ingredients, preparation methods, or cross-contamination and does not guarantee food safety.";
