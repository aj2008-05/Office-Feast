import { describe, expect, it } from "vitest";
import {
  computeEventOverviewMetrics,
  findDuplicateRegistrationGroups,
  joinDishesWithRegistrations,
} from "../../utils/eventMetrics.js";

describe("Event overview metrics and HR duplicate review helpers", () => {
  const registrations = [
    {
      registrationId: "r1",
      employeeName: "Sam Verma",
      department: "Engineering",
      rsvpStatus: "Attending",
      bringingDish: true,
      dietaryPreferences: ["Vegetarian"],
      allergies: ["Peanuts"],
      createdAt: "2026-12-18T10:00:00Z",
    },
    {
      registrationId: "r2",
      employeeName: "  sam   verma ",
      department: " engineering ",
      rsvpStatus: "Attending",
      bringingDish: false,
      dietaryPreferences: ["Vegan"],
      allergies: [],
      createdAt: "2026-12-18T12:00:00Z",
    },
    {
      registrationId: "r3",
      employeeName: "Alex",
      rsvpStatus: "Not Attending",
      bringingDish: false,
      dietaryPreferences: ["Gluten-Free"],
      allergies: ["Soy"],
      createdAt: "2026-12-18T11:00:00Z",
    },
  ];

  const dishes = [
    {
      dishId: "d1",
      registrationId: "r1",
      dishName: "Paneer Tikka",
      category: "Starters",
      dietaryClassification: ["Vegetarian"],
      estimatedServings: 8,
      declaredAllergens: ["Milk"],
    },
    {
      dishId: "d2",
      registrationId: "r1",
      dishName: "Fruit Punch",
      category: "Beverages",
      dietaryClassification: ["Vegan"],
      estimatedServings: 12,
      declaredAllergens: [],
    },
  ];

  it("counts food intent and dietary preferences among Attending registrations only", () => {
    const metrics = computeEventOverviewMetrics(registrations, dishes, { maxParticipants: 10 });
    expect(metrics.totalRegistrations).toBe(3);
    expect(metrics.attendingCount).toBe(2);
    expect(metrics.notAttendingCount).toBe(1);
    expect(metrics.bringingFoodCount).toBe(1);
    expect(metrics.notBringingFoodCount).toBe(1);
    expect(metrics.maxParticipants).toBe(10);
    expect(metrics.remainingCapacity).toBe(8);
    expect(metrics.totalDishes).toBe(2);
    expect(metrics.totalEstimatedServings).toBe(20);
    expect(metrics.dietaryClassificationDistribution).toEqual({
      Vegetarian: 1,
      "Non-vegetarian": 0,
      Vegan: 1,
      "Other / Not specified": 0,
    });
    expect(metrics.missingCategories).toEqual([
      "Main Course",
      "Rice and Breads",
      "Desserts",
      "Snacks",
    ]);
    expect(metrics.dietaryPreferenceCounts).toEqual([
      { name: "Vegetarian", count: 1 },
      { name: "Vegan", count: 1 },
    ]);
    expect(metrics.recentRegistrations.map((r) => r.registrationId)).toEqual(["r2", "r3", "r1"]);
  });

  it("flags normalised duplicate name + department pairs including missing departments", () => {
    const groups = findDuplicateRegistrationGroups([
      ...registrations,
      { registrationId: "r4", employeeName: "Mia", rsvpStatus: "Attending" },
      { registrationId: "r5", employeeName: " mia ", department: "", rsvpStatus: "Attending" },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].map((r) => r.registrationId)).toEqual(["r1", "r2"]);
    expect(groups[1].map((r) => r.registrationId)).toEqual(["r4", "r5"]);
  });

  it("joins contributor names to dishes by registrationId", () => {
    const joined = joinDishesWithRegistrations(dishes, registrations);
    expect(joined[0].contributorName).toBe("Sam Verma");
    expect(joined[0].contributorDepartment).toBe("Engineering");
  });
});
