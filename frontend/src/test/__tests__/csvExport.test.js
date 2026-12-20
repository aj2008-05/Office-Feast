import { describe, expect, it } from "vitest";
import { buildCsvFilename, buildEventCsv, sanitizeCsvText } from "../../utils/csvExport.js";

describe("CSV export builder (API_CONTRACT §10)", () => {
  const event = { eventId: "evt_1", eventName: 'Potluck "2027"', eventDate: "2027-01-15" };

  it("generates exact 11-column CRLF CSV, neutralising formulas and preserving 0-dish rows", () => {
    const registrations = [
      {
        registrationId: "reg_1",
        eventId: "evt_1",
        employeeName: "=cmd|' /C calc'!A0",
        department: "Engineering",
        rsvpStatus: "Attending",
        bringingDish: true,
        dietaryPreferences: ["Vegan"],
        allergies: ["Peanuts"],
        comments: "Sensitive note excluded from CSV",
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
    expect(csv).not.toContain("Vegan");
    expect(csv).not.toContain("Peanuts");
    expect(csv).not.toContain("Sensitive note excluded from CSV");
  });

  it("neutralises leading tab, CR, LF, @, - and handles empty events cleanly", () => {
    expect(sanitizeCsvText("@SUM(1,2)")).toBe("'@SUM(1,2)");
    expect(sanitizeCsvText("  -100")).toBe("'  -100");
    expect(sanitizeCsvText("\tcmd")).toBe("'\tcmd");
    expect(sanitizeCsvText("\ncmd")).toBe("'\ncmd");
    expect(sanitizeCsvText("Rahul Sharma")).toBe("Rahul Sharma");

    const emptyCsv = buildEventCsv({ event, registrations: [], dishes: [] });
    expect(emptyCsv).toBe(
      "eventId,eventName,registrationId,employeeName,department,rsvpStatus,bringingDish,dishId,dishName,category,estimatedServings"
    );
    expect(buildCsvFilename(event)).toBe("potluck-2027-2027-01-15.csv");
  });

  it("aborts when a dish has no matching parent registration or event mismatches", () => {
    expect(() =>
      buildEventCsv({
        event,
        registrations: [],
        dishes: [{ dishId: "d1", eventId: "evt_1", registrationId: "missing" }],
      })
    ).toThrow(/changed while collecting/i);

    expect(() =>
      buildEventCsv({
        event,
        registrations: [{ registrationId: "r1", employeeName: "Sam", rsvpStatus: "Attending" }],
        dishes: [{ dishId: "d1", eventId: "other_event", registrationId: "r1" }],
      })
    ).toThrow(/changed while collecting/i);
  });
});
