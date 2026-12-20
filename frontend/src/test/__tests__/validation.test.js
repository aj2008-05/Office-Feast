import { describe, expect, it } from "vitest";
import {
  getEventTransitionEligibility,
  validateDishInput,
  validateEventInput,
  validateRegistrationInput,
} from "../../utils/validation.js";
import { SAMPLE_EVENT_INPUT, SAMPLE_RAHUL_REGISTRATION } from "../fixtures/contractFixtures.js";

describe("Contract validation rules", () => {
  it("accepts a valid event input", () => {
    const result = validateEventInput(SAMPLE_EVENT_INPUT, {
      nowMs: Date.parse("2027-01-01T00:00:00Z"),
    });
    expect(result.isValid).toBe(true);
  });

  it("rejects invalid event end time before start time and capacity below attendance", () => {
    const result = validateEventInput(
      {
        ...SAMPLE_EVENT_INPUT,
        startTime: "15:00",
        endTime: "12:00",
        maxParticipants: 2,
      },
      {
        isEdit: true,
        currentStatus: "Open",
        previousDeadlineUtc: SAMPLE_EVENT_INPUT.registrationDeadline,
        confirmedAttendance: 5,
        nowMs: Date.parse("2027-01-01T00:00:00Z"),
      }
    );
    expect(result.isValid).toBe(false);
    expect(result.errors.endTime).toBeDefined();
    expect(result.errors.maxParticipants).toBeDefined();
  });

  it("allows editing venue on an Open event when an expired deadline is unchanged, but rejects changing to a past deadline", () => {
    const expiredDeadline = "2026-12-01T18:00:00Z";
    const nowMs = Date.parse("2027-01-01T00:00:00Z");

    const unchangedDeadlineEdit = validateEventInput(
      {
        ...SAMPLE_EVENT_INPUT,
        registrationDeadline: expiredDeadline,
        venue: "Updated Hall",
      },
      {
        isEdit: true,
        currentStatus: "Open",
        previousDeadlineUtc: expiredDeadline,
        nowMs,
      }
    );
    expect(unchangedDeadlineEdit.isValid).toBe(true);

    const changedDeadlineEdit = validateEventInput(
      {
        ...SAMPLE_EVENT_INPUT,
        registrationDeadline: "2026-12-05T18:00:00Z",
      },
      {
        isEdit: true,
        currentStatus: "Open",
        previousDeadlineUtc: expiredDeadline,
        nowMs,
      }
    );
    expect(changedDeadlineEdit.isValid).toBe(false);
    expect(changedDeadlineEdit.errors.registrationDeadline).toMatch(/future/i);
  });

  it("computes exact lifecycle transition and deletion eligibility", () => {
    const base = {
      eventDate: "2027-01-15",
      startTime: "12:00",
      endTime: "15:00",
      registrationDeadline: "2027-01-12T18:00:00Z",
    };
    const beforeDeadline = Date.parse("2027-01-10T00:00:00Z");
    const afterDeadlineBeforeEnd = Date.parse("2027-01-14T00:00:00Z");
    const afterEnd = Date.parse("2027-01-15T09:30:00Z"); // 15:00 IST = 09:30 UTC

    expect(getEventTransitionEligibility({ ...base, status: "Draft" }, beforeDeadline)).toMatchObject({
      canOpen: true,
      canDelete: true,
      canEdit: true,
    });
    expect(getEventTransitionEligibility({ ...base, status: "Draft" }, afterDeadlineBeforeEnd)).toMatchObject({
      canOpen: false,
      canDelete: true,
    });
    expect(getEventTransitionEligibility({ ...base, status: "Open" }, beforeDeadline)).toMatchObject({
      canClose: true,
      canDelete: false,
      canComplete: false,
    });
    expect(getEventTransitionEligibility({ ...base, status: "Closed" }, afterDeadlineBeforeEnd)).toMatchObject({
      canReopen: false,
      canComplete: false,
      canDelete: true,
    });
    expect(getEventTransitionEligibility({ ...base, status: "Closed" }, afterEnd)).toMatchObject({
      canComplete: true,
      canDelete: true,
    });
    expect(getEventTransitionEligibility({ ...base, status: "Completed" }, afterEnd)).toMatchObject({
      isCompleted: true,
      canEdit: false,
      canDelete: false,
      canReopen: false,
    });
  });

  it("rejects Not Attending with bringingDish=true or dishes present", () => {
    const result = validateRegistrationInput({
      ...SAMPLE_RAHUL_REGISTRATION,
      rsvpStatus: "Not Attending",
      bringingDish: true,
    });
    expect(result.isValid).toBe(false);
    expect(result.errors.bringingDish).toBeDefined();
    expect(result.errors.dishes).toBeDefined();
  });

  it("requires single-element dietaryClassification array and >=1 ingredient", () => {
    const badScalar = validateDishInput({
      ...SAMPLE_RAHUL_REGISTRATION.dishes[0],
      dietaryClassification: "Vegan",
      ingredients: [],
      estimatedServings: 0,
    });
    expect(badScalar.isValid).toBe(false);
    expect(badScalar.errors.dietaryClassification).toBeDefined();
    expect(badScalar.errors.ingredients).toBeDefined();
    expect(badScalar.errors.estimatedServings).toBeDefined();

    const badMultiple = validateDishInput({
      ...SAMPLE_RAHUL_REGISTRATION.dishes[0],
      dietaryClassification: ["Vegetarian", "Vegan"],
    });
    expect(badMultiple.isValid).toBe(false);
    expect(badMultiple.errors.dietaryClassification).toBeDefined();
  });
});
