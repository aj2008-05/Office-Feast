import { beforeEach, describe, expect, it } from "vitest";
import { mockApi } from "../../api/mockApi.js";
import { collectAllPages } from "../../api/paginatedFetch.js";
import { resetMockDb } from "../../mocks/mockDb.js";
import {
  SAMPLE_EVENT_INPUT,
  SAMPLE_RAHUL_REGISTRATION,
  SAMPLE_SAM_REGISTRATION,
} from "../fixtures/contractFixtures.js";

describe("Mock API contract scenarios (TESTING_PLAN §14)", () => {
  beforeEach(() => {
    resetMockDb("empty");
  });

  it("enforces Draft 404 public visibility, lifecycle transitions, and Completed read-only lock", async () => {
    const created = await mockApi.createEvent({ ...SAMPLE_EVENT_INPUT, status: "Draft" });
    const eventId = created.data.eventId;

    await expect(mockApi.getPublicEvent(eventId)).rejects.toMatchObject({
      status: 404,
      code: "EVENT_NOT_FOUND",
    });

    await expect(mockApi.updateEventStatus(eventId, "Closed")).rejects.toMatchObject({
      status: 409,
      code: "INVALID_TRANSITION",
    });

    await mockApi.updateEventStatus(eventId, "Open");
    const pub = await mockApi.getPublicEvent(eventId);
    expect(pub.data.status).toBe("Open");
    expect(pub.data.maxParticipants).toBeUndefined();

    await expect(mockApi.updateEventStatus(eventId, "Open")).rejects.toMatchObject({
      status: 409,
      code: "INVALID_TRANSITION",
    });
    await expect(mockApi.updateEventStatus(eventId, "Completed")).rejects.toMatchObject({
      status: 409,
      code: "INVALID_TRANSITION",
    });
    await expect(mockApi.deleteEvent(eventId)).rejects.toMatchObject({
      status: 409,
      code: "EVENT_LOCKED",
    });

    await mockApi.updateEventStatus(eventId, "Closed");
    await mockApi.updateEventStatus(eventId, "Open");

    // Backdate event date/time to test Closed -> Completed
    await mockApi.updateEventStatus(eventId, "Closed");
    await mockApi.updateEvent(eventId, {
      eventDate: "2020-01-01",
      startTime: "10:00",
      endTime: "12:00",
      registrationDeadline: "2019-12-31T18:00:00Z",
    });
    await mockApi.updateEventStatus(eventId, "Completed");

    await expect(mockApi.updateEventStatus(eventId, "Open")).rejects.toMatchObject({
      status: 409,
      code: "INVALID_TRANSITION",
    });
    await expect(mockApi.deleteEvent(eventId)).rejects.toMatchObject({
      status: 409,
      code: "EVENT_LOCKED",
    });
    await expect(mockApi.updateEvent(eventId, { venue: "New Hall" })).rejects.toMatchObject({
      status: 409,
      code: "EVENT_LOCKED",
    });
  });

  it("enforces capacity for Attending only, DISHES_EXIST, pagination, analysis & assistant privacy", async () => {
    const created = await mockApi.createEvent(SAMPLE_EVENT_INPUT); // maxParticipants: 2
    const eventId = created.data.eventId;

    const r1 = await mockApi.submitPublicRegistration(eventId, SAMPLE_RAHUL_REGISTRATION);
    await mockApi.submitPublicRegistration(eventId, SAMPLE_SAM_REGISTRATION);

    // 3rd Attending hits 409 CAPACITY_FULL, while Not Attending still succeeds
    await expect(
      mockApi.submitPublicRegistration(eventId, SAMPLE_SAM_REGISTRATION)
    ).rejects.toMatchObject({ status: 409, code: "CAPACITY_FULL" });

    const declined = await mockApi.submitPublicRegistration(eventId, {
      employeeName: "Alex",
      rsvpStatus: "Not Attending",
      bringingDish: false,
    });
    expect(declined.data.registrationId).toBeTruthy();

    // Cannot edit declining RSVP into Attending when full
    await expect(
      mockApi.updateRegistration(declined.data.registrationId, { rsvpStatus: "Attending" })
    ).rejects.toMatchObject({ status: 409, code: "CAPACITY_FULL" });

    // Cannot mark registration Not Attending while dishes still exist
    await expect(
      mockApi.updateRegistration(r1.data.registrationId, {
        rsvpStatus: "Not Attending",
        bringingDish: false,
      })
    ).rejects.toMatchObject({ status: 409, code: "DISHES_EXIST" });

    // Pagination with limit=1
    const allRegs = await collectAllPages(
      (params) => mockApi.listEventRegistrations(eventId, params),
      { limit: 1 }
    );
    expect(allRegs).toHaveLength(3);

    await expect(
      mockApi.listEventRegistrations(eventId, { nextToken: "bad-cursor" })
    ).rejects.toMatchObject({ status: 400, code: "INVALID_PAGE_TOKEN" });

    // Empty analysis before first run returns 200 with data: null
    const emptyLatest = await mockApi.getLatestAnalysis(eventId);
    expect(emptyLatest.data).toBeNull();

    // Run analysis, then delete the only dish -> first run becomes outdated
    const analysisRes = await mockApi.analyseEvent(eventId);
    expect(analysisRes.data.isOutdated).toBe(false);
    const dishesRes = await mockApi.listEventDishes(eventId);
    await mockApi.deleteDish(dishesRes.data[0].dishId);

    const staleLatest = await mockApi.getLatestAnalysis(eventId);
    expect(staleLatest.data.isOutdated).toBe(true);

    // Reject identifiable employee query in assistant
    await expect(
      mockApi.askAssistant(eventId, "Who is allergic to peanuts?")
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    const assistantOk = await mockApi.askAssistant(eventId, "Do we have enough food?");
    expect(assistantOk.data.answer).toMatch(/outdated/i);
  });
});
