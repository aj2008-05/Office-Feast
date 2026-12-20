import { createDefaultSeedData, createEmptyHrSeedData } from "./scenarios.js";

const STORAGE_KEY = "office_feast_mock_db_v1";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

let dbState = loadInitialState();
let idCounter = 1000;

function loadInitialState() {
  if (typeof window !== "undefined" && window.sessionStorage) {
    try {
      const saved = window.sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // Ignore storage failures in test or restricted contexts
    }
  }
  return createDefaultSeedData();
}

export function persistMockDb() {
  if (typeof window !== "undefined" && window.sessionStorage) {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(dbState));
    } catch {
      // Ignore storage failures
    }
  }
}

export function getMockDb() {
  return dbState;
}

export function resetMockDb(preset = "default") {
  if (preset === "empty") {
    dbState = createEmptyHrSeedData();
  } else {
    dbState = createDefaultSeedData();
  }
  persistMockDb();
  return clone(dbState);
}

export function setMockFaults(nextFaults) {
  dbState.faults = { ...dbState.faults, ...nextFaults };
  persistMockDb();
}

export function nextMockId(prefix) {
  idCounter += 1;
  return `${prefix}_${Date.now()}_${idCounter}`;
}

export function nextMonotonicUtcTimestamp(currentFloorIso = "") {
  const nowMs = Date.now();
  const floorMs = currentFloorIso ? Date.parse(currentFloorIso) : 0;
  const targetMs = Number.isNaN(floorMs) ? nowMs : Math.max(nowMs, floorMs + 1);
  return new Date(targetMs).toISOString();
}
