import { CSV_COLUMNS } from "../config/constants.js";

const FORMULA_RISK_REGEX = /^(?:[\t\r\n]|[\s]*[=+\-@])/;

/**
 * Neutralises spreadsheet formula prefixes by prepending an apostrophe
 * when text begins with tab, CR, LF, or optional whitespace followed by =, +, -, or @.
 */
export function sanitizeCsvText(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (FORMULA_RISK_REGEX.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Encodes a single CSV cell per API_CONTRACT §10:
 * - Booleans as "true" / "false"
 * - Embedded quotes doubled
 * - Every data cell wrapped in double quotes
 */
export function formatCsvCell(value, { isText = true } = {}) {
  if (value === null || value === undefined) {
    return '""';
  }
  if (typeof value === "boolean") {
    return `"${value ? "true" : "false"}"`;
  }
  if (typeof value === "number") {
    return `"${String(value)}"`;
  }
  const safe = isText ? sanitizeCsvText(value) : String(value);
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Generates an RFC 4180 UTF-8 CSV string with CRLF line endings.
 * Aborts by throwing if parent event data is missing or any dish lacks a parent registration.
 */
export function buildEventCsv({ event, registrations, dishes }) {
  if (!event || !event.eventId || !event.eventName) {
    throw new Error("Cannot generate CSV without complete event details.");
  }
  if (!Array.isArray(registrations) || !Array.isArray(dishes)) {
    throw new Error("Cannot generate CSV without complete registration and dish lists.");
  }

  const registrationIds = new Set(registrations.map((r) => r.registrationId));
  const dishesByRegistration = new Map();

  for (const dish of dishes) {
    if (!registrationIds.has(dish.registrationId) || dish.eventId !== event.eventId) {
      throw new Error(
        "Event data changed while collecting export pages. Please retry the export."
      );
    }
    const existing = dishesByRegistration.get(dish.registrationId) || [];
    existing.push(dish);
    dishesByRegistration.set(dish.registrationId, existing);
  }

  const lines = [CSV_COLUMNS.join(",")];

  for (const reg of registrations) {
    const baseCells = [
      formatCsvCell(event.eventId),
      formatCsvCell(event.eventName),
      formatCsvCell(reg.registrationId),
      formatCsvCell(reg.employeeName),
      formatCsvCell(reg.department ?? ""),
      formatCsvCell(reg.rsvpStatus),
      formatCsvCell(Boolean(reg.bringingDish)),
    ];

    const regDishes = dishesByRegistration.get(reg.registrationId) || [];

    if (regDishes.length === 0) {
      lines.push(
        [...baseCells, formatCsvCell(""), formatCsvCell(""), formatCsvCell(""), formatCsvCell("")].join(",")
      );
    } else {
      for (const dish of regDishes) {
        lines.push(
          [
            ...baseCells,
            formatCsvCell(dish.dishId),
            formatCsvCell(dish.dishName),
            formatCsvCell(dish.category),
            formatCsvCell(dish.estimatedServings),
          ].join(",")
        );
      }
    }
  }

  return lines.join("\r\n");
}

export function buildCsvFilename(event) {
  const slug = String(event?.eventName || "office-feast-event")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const datePart = event?.eventDate || "export";
  return `${slug || "office-feast"}-${datePart}.csv`;
}

export function triggerCsvDownload(csvContent, filename) {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
