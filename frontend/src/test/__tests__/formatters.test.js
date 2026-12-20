import { describe, expect, it } from "vitest";
import {
  dedupeNormalizedTags,
  isDeadlineExpired,
  isValidCalendarDate,
  toUtcIsoFromIst,
  utcIsoToIstDateAndTime,
} from "../../utils/formatters.js";

describe("Asia/Kolkata timezone and tag normalisation utilities", () => {
  it("converts 2027-01-12 23:30 IST to 2027-01-12T18:00:00Z", () => {
    expect(toUtcIsoFromIst("2027-01-12", "23:30")).toBe("2027-01-12T18:00:00Z");
  });

  it("converts UTC instant back to IST date and time", () => {
    expect(utcIsoToIstDateAndTime("2027-01-12T18:00:00Z")).toEqual({
      date: "2027-01-12",
      time: "23:30",
    });
  });

  it("treats deadline as exclusive at the exact UTC second", () => {
    const deadline = "2027-01-12T18:00:00Z";
    expect(isDeadlineExpired(deadline, Date.parse("2027-01-12T17:59:59Z"))).toBe(false);
    expect(isDeadlineExpired(deadline, Date.parse("2027-01-12T18:00:00Z"))).toBe(true);
    expect(isDeadlineExpired(deadline, Date.parse("2027-01-12T18:00:01Z"))).toBe(true);
  });

  it("rejects non-existent calendar dates like 2027-02-29", () => {
    expect(isValidCalendarDate("2027-02-29")).toBe(false);
    expect(isValidCalendarDate("2028-02-29")).toBe(true);
  });

  it("normalises whitespace and deduplicates tags preserving first spelling", () => {
    expect(dedupeNormalizedTags(["  Vegan ", "vegan", "Gluten   Free", "  ", "gluten free"])).toEqual([
      "Vegan",
      "Gluten Free",
    ]);
  });
});
