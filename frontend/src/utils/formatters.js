import { OFFICE_TIMEZONE, OFFICE_TIMEZONE_LABEL } from "../config/constants.js";

/**
 * Normalises whitespace by trimming ends and collapsing internal whitespace runs.
 */
export function normalizeText(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ");
}

/**
 * Deduplicates a tag list case-insensitively after whitespace normalisation,
 * preserving the first occurrence's spelling.
 */
export function dedupeNormalizedTags(tags = []) {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  const result = [];
  for (const raw of tags) {
    const cleaned = normalizeText(raw);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }
  return result;
}

/**
 * Checks whether a YYYY-MM-DD string represents a real calendar date.
 */
export function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Checks whether an HH:mm string is a valid 24-hour clock time.
 */
export function isValidClockTime(timeStr) {
  if (typeof timeStr !== "string" || !/^\d{2}:\d{2}$/.test(timeStr)) {
    return false;
  }
  const [hours, minutes] = timeStr.split(":").map(Number);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

/**
 * Converts an Asia/Kolkata (IST, UTC+05:30) date and HH:mm clock time
 * into a UTC ISO 8601 instant ending in Z (e.g. "2027-01-12T18:00:00Z").
 */
export function toUtcIsoFromIst(dateStr, timeStr) {
  if (!isValidCalendarDate(dateStr) || !isValidClockTime(timeStr)) {
    return null;
  }
  const instant = new Date(`${dateStr}T${timeStr}:00+05:30`);
  if (Number.isNaN(instant.getTime())) {
    return null;
  }
  return instant.toISOString().replace(".000Z", "Z");
}

/**
 * Converts a UTC ISO timestamp back into YYYY-MM-DD and HH:mm in Asia/Kolkata (IST).
 */
export function utcIsoToIstDateAndTime(utcIso) {
  if (!utcIso) return { date: "", time: "" };
  const parsed = new Date(utcIso);
  if (Number.isNaN(parsed.getTime())) return { date: "", time: "" };

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: OFFICE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(parsed).map((part) => [part.type, part.value])
  );

  // Guard against environments formatting midnight as "24"
  const hour = parts.hour === "24" ? "00" : parts.hour;
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${hour}:${parts.minute}`,
  };
}

/**
 * Formats YYYY-MM-DD cleanly for display in Asia/Kolkata office time.
 */
export function formatEventDate(dateStr) {
  if (!isValidCalendarDate(dateStr)) return dateStr || "—";
  const [year, month, day] = dateStr.split("-").map(Number);
  const utcMidday = new Date(Date.UTC(year, month - 1, day, 6, 30, 0));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: OFFICE_TIMEZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(utcMidday);
}

/**
 * Formats a UTC ISO instant in Asia/Kolkata with explicit IST zone label.
 */
export function formatIstDateTime(utcIso) {
  if (!utcIso) return "—";
  const parsed = new Date(utcIso);
  if (Number.isNaN(parsed.getTime())) return "—";

  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: OFFICE_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(parsed);

  return `${formatted} ${OFFICE_TIMEZONE_LABEL}`;
}

/**
 * Formats event schedule consistently with office timezone label.
 */
export function formatEventSchedule(eventDate, startTime, endTime) {
  const dateLabel = formatEventDate(eventDate);
  if (!startTime || !endTime) return dateLabel;
  return `${dateLabel} • ${startTime} – ${endTime} ${OFFICE_TIMEZONE_LABEL}`;
}

/**
 * Deadline is exclusive: valid strictly before registrationDeadline, expired at or after.
 */
export function isDeadlineExpired(utcDeadlineIso, nowMs = Date.now()) {
  if (!utcDeadlineIso) return false;
  const deadlineMs = Date.parse(utcDeadlineIso);
  if (Number.isNaN(deadlineMs)) return false;
  return nowMs >= deadlineMs;
}

/**
 * Checks whether the event's end time in Asia/Kolkata has been reached or passed.
 */
export function hasEventEnded(eventDate, endTime, nowMs = Date.now()) {
  const endUtc = toUtcIsoFromIst(eventDate, endTime);
  if (!endUtc) return false;
  return nowMs >= Date.parse(endUtc);
}
