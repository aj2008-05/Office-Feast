import { describe, expect, it } from "vitest";
import { buildEventCsv } from "../../utils/csvExport.js";

describe("CSV export builder (API_CONTRACT §10)", () => {
  const event = { eventId: "evt_1", eventName: 'Potluck "2027"' };

  it("generates exact 11-column CRLF CSV, neutralising formulas and preserving 0-dish rows", () => {
    const registrations = [
      {
        registrationId: "reg_1",
        eventId: "evt_1",
        employeeName: "=cmd|' /C calc'!A0",
        department: "Engineering",
        rsvpStatus: "Attending",
        bringingDish: true,
      },
      {
        registrationId: "reg_2",
        eventId: "evt_1",
        employeeName: "Sam",
        rsvpStatus: "Attending",
        bringingDish: false,
      },
    ];

    const dishes = [
      {
        dishId: "dish_1",
        eventId: "evt_1",
        registrationId: "reg_1",
        dishName: 'Paneer "Special"',
        category: "Main Course",
        estimatedServings: 10,
      },
      {
        dishId: "dish_2",
        eventId: "evt_1",
        registrationId: "reg_1",
        dishName: " +Chutney",
        category: "Starters",
        estimatedServings: 5,
      },
    ];

    const csv = buildEventCsv({ event, registrations, dishes });
    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(
      "eventId,eventName,registrationId,employeeName,department,rsvpStatus,bringingDish,dishId,dishName,category,estimatedServings"
    );
    expect(lines[1]).toBe(
      '"evt_1","Potluck ""2027""","reg_1","\'=cmd|\' /C calc\'!A0","Engineering","Attending","true","dish_1","Paneer ""Special""","Main Course","10"'
    );
    expect(lines[2]).toContain('"\' +Chutney"');
    expect(lines[3]).toBe('"evt_1","Potluck ""2027""","reg_2","Sam","","Attending","false","","","",""');
  });

  it("aborts when a dish has no matching parent registration", () => {
    expect(() =>
      buildEventCsv({
        event,
        registrations: [],
        dishes: [{ dishId: "d1", eventId: "evt_1", registrationId: "missing" }],
      })
    ).toThrow(/changed while collecting/i);
  });
});
