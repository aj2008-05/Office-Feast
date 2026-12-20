import { DIETARY_CLASSIFICATIONS, FOOD_CATEGORIES } from "../config/constants.js";
import { normalizeText } from "./formatters.js";

/**
 * Computes live display metrics strictly following PROJECT_SPEC §6.1:
 * - RSVP totals count all accepted registrations.
 * - Food intent and dietary preferences count Attending registrations only.
 * - Category and dietary classification counts iterate all submitted dishes.
 * - Recent activity returns the 5 newest registrations by createdAt descending.
 */
export function computeEventOverviewMetrics(registrations = [], dishes = [], event = null) {
  const attending = registrations.filter((r) => r.rsvpStatus === "Attending");
  const notAttending = registrations.filter((r) => r.rsvpStatus === "Not Attending");

  const bringingFoodCount = attending.filter((r) => Boolean(r.bringingDish)).length;
  const notBringingFoodCount = attending.length - bringingFoodCount;

  const categoryDistribution = Object.fromEntries(FOOD_CATEGORIES.map((cat) => [cat, 0]));
  const dietaryClassificationDistribution = Object.fromEntries(
    DIETARY_CLASSIFICATIONS.map((label) => [label, 0])
  );
  let totalEstimatedServings = 0;

  for (const dish of dishes) {
    if (Object.prototype.hasOwnProperty.call(categoryDistribution, dish.category)) {
      categoryDistribution[dish.category] += 1;
    }
    const classification = Array.isArray(dish.dietaryClassification)
      ? dish.dietaryClassification[0]
      : undefined;
    if (
      classification &&
      Object.prototype.hasOwnProperty.call(dietaryClassificationDistribution, classification)
    ) {
      dietaryClassificationDistribution[classification] += 1;
    }
    if (typeof dish.estimatedServings === "number" && dish.estimatedServings > 0) {
      totalEstimatedServings += dish.estimatedServings;
    }
  }

  const maxParticipants =
    typeof event?.maxParticipants === "number" ? event.maxParticipants : null;
  const remainingCapacity =
    maxParticipants !== null ? Math.max(0, maxParticipants - attending.length) : null;

  const dietaryPreferencesMap = new Map();
  const attendeeAllergiesMap = new Map();

  for (const reg of attending) {
    for (const pref of reg.dietaryPreferences || []) {
      const label = normalizeText(pref);
      if (!label) continue;
      dietaryPreferencesMap.set(label, (dietaryPreferencesMap.get(label) || 0) + 1);
    }
    for (const allergy of reg.allergies || []) {
      const label = normalizeText(allergy);
      if (!label) continue;
      attendeeAllergiesMap.set(label, (attendeeAllergiesMap.get(label) || 0) + 1);
    }
  }

  const dishAllergensMap = new Map();
  for (const dish of dishes) {
    for (const allergen of dish.declaredAllergens || []) {
      const label = normalizeText(allergen);
      if (!label) continue;
      dishAllergensMap.set(label, (dishAllergensMap.get(label) || 0) + 1);
    }
  }

  const recentRegistrations = [...registrations]
    .sort((a, b) => {
      if (b.createdAt !== a.createdAt) {
        return b.createdAt.localeCompare(a.createdAt);
      }
      return String(a.registrationId).localeCompare(String(b.registrationId));
    })
    .slice(0, 5);

  return {
    totalRegistrations: registrations.length,
    attendingCount: attending.length,
    notAttendingCount: notAttending.length,
    bringingFoodCount,
    notBringingFoodCount,
    maxParticipants,
    remainingCapacity,
    totalDishes: dishes.length,
    totalEstimatedServings,
    categoryDistribution,
    missingCategories: FOOD_CATEGORIES.filter((cat) => categoryDistribution[cat] === 0),
    dietaryClassificationDistribution,
    dietaryClassificationCounts: DIETARY_CLASSIFICATIONS.map((label) => ({
      name: label,
      count: dietaryClassificationDistribution[label] || 0,
    })),
    dietaryPreferenceCounts: Array.from(dietaryPreferencesMap.entries()).map(([name, count]) => ({
      name,
      count,
    })),
    attendeeAllergyCounts: Array.from(attendeeAllergiesMap.entries()).map(([name, count]) => ({
      name,
      count,
    })),
    dishAllergenCounts: Array.from(dishAllergensMap.entries()).map(([name, count]) => ({
      name,
      count,
    })),
    recentRegistrations,
  };
}

/**
 * Flags matching trimmed, whitespace-collapsed, case-insensitive name + department pairs
 * (including two missing departments) strictly for HR review.
 */
export function findDuplicateRegistrationGroups(registrations = []) {
  const groups = new Map();

  for (const reg of registrations) {
    const normName = normalizeText(reg.employeeName).toLowerCase();
    const normDept = normalizeText(reg.department || "").toLowerCase();
    if (!normName) continue;
    const key = `${normName}::${normDept}`;
    const list = groups.get(key) || [];
    list.push(reg);
    groups.set(key, list);
  }

  return Array.from(groups.values()).filter((group) => group.length > 1);
}

/**
 * Joins dishes with their submitting registration so HR sees contributor name & department.
 */
export function joinDishesWithRegistrations(dishes = [], registrations = []) {
  const regMap = new Map(registrations.map((reg) => [reg.registrationId, reg]));
  return dishes.map((dish) => {
    const owner = regMap.get(dish.registrationId);
    return {
      ...dish,
      contributorName: owner?.employeeName || "Unknown contributor",
      contributorDepartment: owner?.department || "",
    };
  });
}
