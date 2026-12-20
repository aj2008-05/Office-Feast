import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../App.jsx";
import { apiClient } from "../../api/apiClient.js";
import { mockApi } from "../../api/mockApi.js";
import { ENV } from "../../config/env.js";
import { getMockDb, persistMockDb, resetMockDb, setMockFaults } from "../../mocks/mockDb.js";

function renderAppAt(path) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

async function signInHrIfNeeded(user) {
  const mockBtn = screen.queryByRole("button", { name: /Enter Mock HR Workspace/i });
  if (mockBtn) {
    await user.click(mockBtn);
  }
}

describe("Stage 7 Event Analysis, Outdated Warnings, Alert Management & CSV Export", () => {
  const originalUseMock = ENV.useMockApi;

  beforeEach(() => {
    ENV.useMockApi = true;
    resetMockDb("default");
    sessionStorage.clear();
  });

  afterEach(() => {
    ENV.useMockApi = originalUseMock;
    setMockFaults({ forceApiFailure: false, forceAssistantUnavailable: false });
    vi.restoreAllMocks();
  });

  it("displays outdated warning on stale analysis, reruns analysis cleanly, and retains sorted history", async () => {
    const user = userEvent.setup();
    const analyseSpy = vi.spyOn(apiClient, "analyseEvent");
    const updateAlertSpy = vi.spyOn(apiClient, "updateAlertStatus");

    renderAppAt("/hr/events/event_potluck_active/analysis");
    await signInHrIfNeeded(user);

    await waitFor(() => {
      expect(
        screen.getByText(/Outdated Analysis Results — Source Data Changed/i)
      ).toBeInTheDocument();
    });

    // Latest snapshot currently is outdated analysis_101 (rendered in snapshot header & history)
    expect(screen.getAllByText("analysis_101").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/Do not treat these figures as current/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Advisory Food-Safety Disclaimer/i)).toBeInTheDocument();

    // Re-run analysis -> new run becomes Latest Run + Current; analysis_101 stays retained below as Historical + Outdated
    await user.click(screen.getByRole("button", { name: /Re-run Analysis/i }));

    await waitFor(() => {
      expect(analyseSpy).toHaveBeenCalledWith("event_potluck_active");
      expect(screen.getByText(/Analysis Execution History \(2\)/i)).toBeInTheDocument();
    });

    expect(
      screen.queryByText(/Outdated Analysis Results — Source Data Changed/i)
    ).not.toBeInTheDocument();

    // Inspect retained historical run (analysis_101) and update its Pending alert (alert_101)
    await user.click(screen.getByRole("button", { name: /Inspect historical run analysis_101/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Inspecting Historical Execution \(Not Latest Run\)/i)
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Mark Reviewed alert_101" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Mark Reviewed alert_101" }));
    await waitFor(() => {
      expect(updateAlertSpy).toHaveBeenCalledWith(
        "event_potluck_active",
        "alert_101",
        "Reviewed"
      );
    });

    // Original message preserved, historical run remains Outdated, return to Latest Run stays Current
    expect(
      screen.getByText(/No contributions yet in Starters, Rice and Breads, or Desserts\./i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Outdated Analysis Results — Source Data Changed/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Return to Latest Run/i }));
    await waitFor(() => {
      expect(
        screen.queryByText(/Outdated Analysis Results — Source Data Changed/i)
      ).not.toBeInTheDocument();
    });
  });

  it("handles empty analysis state, Draft restrictions, Completed read-only mode, and paginated history", async () => {
    const user = userEvent.setup();

    // 1. Fresh event with zero analyses yet
    renderAppAt("/hr/events/event_fresh_empty/analysis");
    await signInHrIfNeeded(user);

    await waitFor(() => {
      expect(screen.getByText(/No analysis has been run for this event/i)).toBeInTheDocument();
      expect(screen.getByText(/No analysis history recorded/i)).toBeInTheDocument();
    });

    // Run initial analysis
    await user.click(screen.getByRole("button", { name: /Analyse Event/i }));
    await waitFor(() => {
      expect(screen.getByText(/Analysis Execution History \(1\)/i)).toBeInTheDocument();
    });

    // Test ALERT_NOT_FOUND error handling gracefully
    vi.spyOn(apiClient, "updateAlertStatus").mockRejectedValueOnce(
      Object.assign(new Error("Alert not found for this event."), {
        status: 404,
        code: "ALERT_NOT_FOUND",
      })
    );
    const reviewButtons = screen.getAllByRole("button", { name: /Mark Reviewed/i });
    await user.click(reviewButtons[0]);
    await waitFor(() => {
      expect(screen.getByText(/Could not update alert/i)).toBeInTheDocument();
    });

    // 2. Navigate to Draft event: analysis execution disabled
    await user.click(screen.getByRole("link", { name: /^Events$/i }));
    await waitFor(() => {
      expect(screen.getByText("Spring Cultural Lunch")).toBeInTheDocument();
    });
    const draftLink = screen
      .getAllByRole("link", { name: /^Manage$/i })
      .find((link) => link.getAttribute("href") === "/hr/events/event_draft_prep");
    await user.click(draftLink);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Spring Cultural Lunch" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("link", { name: /^Analysis$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Draft Event — Analysis Unavailable/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Analyse Event/i })).not.toBeInTheDocument();

    // 3. Multi-page analysis history + Completed read-only enforcement on event_historical_done
    const db = getMockDb();
    db.analyses.analysis_400 = {
      analysisId: "analysis_400",
      eventId: "event_historical_done",
      analysedAt: "2026-11-30T10:30:00.000000Z",
      attendanceCount: 2,
      totalEstimatedServings: 20,
      categoryDistribution: {
        Starters: 1,
        "Main Course": 0,
        "Rice and Breads": 1,
        Desserts: 0,
        Beverages: 0,
        Snacks: 0,
      },
      findings: ["Earlier completed snapshot."],
      alerts: [],
      dataUpdatedAt: "2026-11-29T10:00:00.000000Z",
    };
    persistMockDb();

    const histSpy = vi
      .spyOn(apiClient, "listAnalysisHistory")
      .mockImplementation((eventId, params) =>
        mockApi.listAnalysisHistory(eventId, { ...params, limit: 1 })
      );

    await user.click(screen.getByRole("link", { name: /^Events$/i }));
    await waitFor(() => {
      expect(screen.getByText("Winter Harvest Potluck 2026")).toBeInTheDocument();
    });
    const completedLink = screen
      .getAllByRole("link", { name: /^Manage$/i })
      .find((link) => link.getAttribute("href") === "/hr/events/event_historical_done");
    await user.click(completedLink);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Winter Harvest Potluck 2026" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("link", { name: /^Analysis$/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Completed Event — Read-Only Historical Analysis/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/Analysis Execution History \(2\)/i)).toBeInTheDocument();
    });

    expect(histSpy).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("button", { name: /Re-run Analysis/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Mark Reviewed/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Alert Updates Disabled/i)).toBeInTheDocument();
  });

  it("exports multi-page CRLF formula-safe CSV cleanly and aborts downloads on page-2 retrieval failures", async () => {
    const user = userEvent.setup();

    // Seed formula-risk registration name to verify full-stack export formula protection
    const db = getMockDb();
    db.registrations.reg_106.employeeName = "=SUM(A1:A2)";
    persistMockDb();

    let capturedCsvText = "";
    const createObjectUrlMock = vi.fn((blob) => {
      blob._capturedTextPromise = blob.text();
      return "blob:mock-csv-url";
    });
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectUrlMock,
      configurable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectUrlMock,
      configurable: true,
    });
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tagName) => {
      const el = origCreateElement(tagName);
      if (tagName.toLowerCase() === "a") {
        vi.spyOn(el, "click").mockImplementation(() => {});
      }
      return el;
    });

    renderAppAt("/hr/events/event_potluck_active/analysis");
    await signInHrIfNeeded(user);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Export CSV/i })).toBeInTheDocument();
    });

    // Force multi-page collection across registrations (limit=2 -> 3 pages) and dishes (limit=2 -> 2 pages)
    const regsSpy = vi
      .spyOn(apiClient, "listEventRegistrations")
      .mockImplementation((eventId, params) =>
        mockApi.listEventRegistrations(eventId, { ...params, limit: 2 })
      );
    const dishesSpy = vi
      .spyOn(apiClient, "listEventDishes")
      .mockImplementation((eventId, params) =>
        mockApi.listEventDishes(eventId, { ...params, limit: 2 })
      );

    await user.click(screen.getByRole("button", { name: /Export CSV/i }));

    await waitFor(() => {
      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
    });
    expect(regsSpy.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(dishesSpy.mock.calls.length).toBeGreaterThanOrEqual(2);

    const exportedBlob = createObjectUrlMock.mock.calls[0][0];
    capturedCsvText = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(exportedBlob);
    });
    const csvLines = capturedCsvText.split("\r\n");

    // 1 header + 7 data rows (6 registrations, Ananya Iyer reg_102 has 2 dishes -> 2 rows; 0-dish rows preserved!)
    expect(csvLines[0]).toBe(
      "eventId,eventName,registrationId,employeeName,department,rsvpStatus,bringingDish,dishId,dishName,category,estimatedServings"
    );
    expect(csvLines).toHaveLength(8);
    expect(capturedCsvText).toContain('"\'=SUM(A1:A2)"');
    expect(csvLines.some((line) => line.includes('"reg_106"') && line.endsWith(',"","","",""'))).toBe(true);
    expect(csvLines.filter((line) => line.includes('"reg_102"'))).toHaveLength(2);
    expect(capturedCsvText).not.toContain("Prefer mild spice");

    // Page-2 retrieval failure must abort export and NEVER call createObjectURL again
    createObjectUrlMock.mockClear();
    let failCount = 0;
    regsSpy.mockImplementation(async (eventId, params) => {
      failCount += 1;
      if (failCount === 2) {
        throw Object.assign(new Error("Simulated page-2 network failure"), { status: 503 });
      }
      return mockApi.listEventRegistrations(eventId, { ...params, limit: 2 });
    });

    await user.click(screen.getByRole("button", { name: /Export CSV/i }));

    await waitFor(() => {
      expect(screen.getByText(/CSV export aborted: Simulated page-2 network failure/i)).toBeInTheDocument();
    });
    expect(createObjectUrlMock).not.toHaveBeenCalled();
  });

  it("protects the /analysis route behind HR authentication and 403 group authorization", async () => {
    const user = userEvent.setup();

    renderAppAt("/hr/events/event_potluck_active/analysis");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Test 403 Non-HR/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Test 403 Non-HR/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Access Denied|HR Permissions Required/i })
      ).toBeInTheDocument();
    });
  });
});
