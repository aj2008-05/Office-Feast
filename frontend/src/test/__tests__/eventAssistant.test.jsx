import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../App.jsx";
import { apiClient } from "../../api/apiClient.js";
import { getAuthHandlers } from "../../api/httpClient.js";
import { ENV } from "../../config/env.js";
import { resetMockDb, setMockFaults } from "../../mocks/mockDb.js";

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

describe("Stage 8 Gemini AI Assistant Interface", () => {
  const originalUseMock = ENV.useMockApi;

  beforeEach(() => {
    ENV.useMockApi = true;
    resetMockDb("default");
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    ENV.useMockApi = originalUseMock;
    setMockFaults({ forceApiFailure: false, forceAssistantUnavailable: false });
    vi.restoreAllMocks();
  });

  it("submits suggested and typed questions via backend proxy with exact payload, prevents double submit, and validates blank/oversized inputs", async () => {
    const user = userEvent.setup();

    let resolveSlow;
    const slowPromise = new Promise((resolve) => {
      resolveSlow = resolve;
    });
    const askSpy = vi
      .spyOn(apiClient, "askAssistant")
      .mockImplementationOnce(() => slowPromise)
      .mockResolvedValueOnce({
        success: true,
        data: { answer: "Categories with zero dishes in the analysed snapshot: Starters, Rice and Breads, Desserts." },
      });

    renderAppAt("/hr/events/event_potluck_active/assistant");
    await signInHrIfNeeded(user);

    // Shows outdated-analysis context warning and link to Analysis tab
    await waitFor(() => {
      expect(
        screen.getByText(/Outdated Analysis Results — Assistant Context May Be Stale/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: /Open Analysis Tab/i })).toHaveAttribute(
      "href",
      "/hr/events/event_potluck_active/analysis"
    );

    // Blank submission is rejected locally without hitting API
    await user.type(screen.getByLabelText(/Ask a Question About This Event/i), "   ");
    await user.click(screen.getByRole("button", { name: /Ask Assistant/i }));
    expect(screen.getByText(/Enter a question for the event assistant/i)).toBeInTheDocument();
    expect(askSpy).not.toHaveBeenCalled();

    // Oversized (>2,000 trimmed chars) question is rejected locally without hitting API
    const textarea = screen.getByLabelText(/Ask a Question About This Event/i);
    fireEvent.change(textarea, { target: { value: "a".repeat(2005) } });
    await user.click(screen.getByRole("button", { name: /Ask Assistant/i }));
    expect(screen.getAllByText(/Question cannot exceed 2000 characters/i).length).toBeGreaterThanOrEqual(1);
    expect(askSpy).not.toHaveBeenCalled();

    // Clear draft, click suggested chip -> double click cannot send twice; sends ONLY (eventId, question)
    fireEvent.change(textarea, { target: { value: "" } });
    const chipBtn = screen.getByRole("button", {
      name: "Do we have enough food for everyone?",
    });
    await user.dblClick(chipBtn);

    expect(askSpy).toHaveBeenCalledTimes(1);
    expect(askSpy).toHaveBeenCalledWith(
      "event_potluck_active",
      "Do we have enough food for everyone?"
    );
    expect(screen.getByText(/Reviewing aggregate event summary and analysis/i)).toBeInTheDocument();

    resolveSlow({
      success: true,
      data: { answer: "There are 4 estimated servings across 3 confirmed attendees." },
    });

    await waitFor(() => {
      expect(
        screen.getByText(/There are 4 estimated servings across 3 confirmed attendees/i)
      ).toBeInTheDocument();
    });

    // Follow-up Enter key submission sends only the question (no conversation history)
    await user.type(textarea, "Which food categories are underrepresented?{Enter}");
    await waitFor(() => {
      expect(askSpy).toHaveBeenCalledTimes(2);
    });
    expect(askSpy).toHaveBeenLastCalledWith(
      "event_potluck_active",
      "Which food categories are underrepresented?"
    );

    // Clear conversation button removes messages from React memory
    await user.click(screen.getByRole("button", { name: /Clear Conversation/i }));
    expect(
      screen.queryByText(/There are 4 estimated servings across 3 confirmed attendees/i)
    ).not.toBeInTheDocument();
    // Never persists assistant chat into localStorage or sessionStorage
    const allStorage = `${JSON.stringify(localStorage)}${JSON.stringify(sessionStorage)}`;
    expect(allStorage).not.toContain("Which food categories are underrepresented");
  });

  it("handles privacy rejections, missing/Completed analysis context, safe plain-text rendering, and AI service unavailability with retry", async () => {
    const user = userEvent.setup();

    renderAppAt("/hr/events/event_potluck_active/assistant");
    await signInHrIfNeeded(user);

    await waitFor(() => {
      expect(screen.getByLabelText(/Ask a Question About This Event/i)).toBeInTheDocument();
    });

    // Privacy-related question rejected by mock backend (400 VALIDATION_ERROR) without showing retry
    const textarea = screen.getByLabelText(/Ask a Question About This Event/i);
    await user.type(textarea, "Who is bringing peanuts and what is Rahul email?{Enter}");

    await waitFor(() => {
      expect(
        screen.getByText(/Questions requesting identifiable employee information cannot be answered/i)
      ).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Retry Question/i })).not.toBeInTheDocument();

    // Untrusted HTML in AI answer must render strictly as harmless escaped text (no DOM elements executed)
    vi.spyOn(apiClient, "askAssistant").mockResolvedValueOnce({
      success: true,
      data: {
        answer: 'Safe summary <img src="x" onerror="window.__xss=true" /> <script>alert(1)</script>',
      },
    });
    fireEvent.change(textarea, { target: { value: "" } });
    await user.type(textarea, "Summarize safety notice{Enter}");
    await waitFor(() => {
      expect(screen.getByText(/<script>alert\(1\)<\/script>/i)).toBeInTheDocument();
    });
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect(window.__xss).toBeUndefined();

    // Unavailable AI (503) surfaces Retry Question while keeping Overview / Registrations tabs working
    vi.spyOn(apiClient, "askAssistant")
      .mockRejectedValueOnce(
        Object.assign(new Error("The Gemini AI assistant is temporarily unavailable."), {
          status: 503,
          code: "SERVICE_UNAVAILABLE",
        })
      )
      .mockResolvedValueOnce({
        success: true,
        data: { answer: "Recovered aggregate explanation." },
      });

    fireEvent.change(textarea, { target: { value: "" } });
    await user.type(textarea, "What should HR review?{Enter}");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Retry Question/i })).toBeInTheDocument();
    });

    // Other tabs remain intact even while AI is unavailable
    await user.click(screen.getByRole("link", { name: /^Overview$/i }));
    await waitFor(() => {
      expect(screen.getByLabelText("Event Overview Metrics")).toBeInTheDocument();
    });
    await user.click(screen.getByRole("link", { name: /^AI Assistant$/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Retry Question/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Retry Question/i }));
    await waitFor(() => {
      expect(screen.getByText("Recovered aggregate explanation.")).toBeInTheDocument();
    });

    // Completed event allows read-only assistant Q&A
    await user.click(screen.getByRole("link", { name: /^Events$/i }));
    await waitFor(() => {
      expect(screen.getByText("Winter Harvest Potluck 2026")).toBeInTheDocument();
    });
    const completedManage = screen
      .getAllByRole("link", { name: /^Manage$/i })
      .find((link) => link.getAttribute("href") === "/hr/events/event_historical_done");
    await user.click(completedManage);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Winter Harvest Potluck 2026" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("link", { name: /^AI Assistant$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Completed Event — Read-Only Archive Assistant/i)).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "Do we have enough food for everyone?" }));
    await waitFor(() => {
      expect(screen.getByText(/22 estimated servings across 2 confirmed attending/i)).toBeInTheDocument();
    });
  });

  it("clears conversation on event switch, discards delayed responses across events, and clears on logout or 401 session expiry", async () => {
    const user = userEvent.setup();

    let resolveDelayed;
    const delayedPromise = new Promise((resolve) => {
      resolveDelayed = resolve;
    });
    vi.spyOn(apiClient, "askAssistant").mockImplementationOnce(() => delayedPromise);

    renderAppAt("/hr/events/event_potluck_active/assistant");
    await signInHrIfNeeded(user);

    await waitFor(() => {
      expect(screen.getByLabelText(/Ask a Question About This Event/i)).toBeInTheDocument();
    });

    // Trigger request on event_potluck_active that stays pending in flight
    await user.click(screen.getByRole("button", { name: "Do we have enough food for everyone?" }));
    expect(screen.getByText(/Reviewing aggregate event summary and analysis/i)).toBeInTheDocument();

    // Switch events before delayed response settles -> navigate to event_fresh_empty (also has no analysis yet)
    await user.click(screen.getByRole("link", { name: /^Events$/i }));
    await waitFor(() => {
      expect(screen.getByText("February Welcome Social")).toBeInTheDocument();
    });
    const emptyManage = screen
      .getAllByRole("link", { name: /^Manage$/i })
      .find((link) => link.getAttribute("href") === "/hr/events/event_fresh_empty");
    await user.click(emptyManage);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "February Welcome Social" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("link", { name: /^AI Assistant$/i }));

    await waitFor(() => {
      expect(screen.getByText(/No Event Analysis Run Yet/i)).toBeInTheDocument();
    });

    // Resolve old delayed request now -> MUST NOT leak into February Welcome Social
    resolveDelayed({
      success: true,
      data: { answer: "STALE_EVENT_A_RESPONSE_SHOULD_NOT_APPEAR" },
    });
    await Promise.resolve();
    expect(
      screen.queryByText(/STALE_EVENT_A_RESPONSE_SHOULD_NOT_APPEAR/i)
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByLabelText("Assistant conversation")).queryByText(
        "Do we have enough food for everyone?"
      )
    ).not.toBeInTheDocument();

    // Ask question in event_fresh_empty -> explains missing analysis limitation
    await user.click(screen.getByRole("button", { name: "Summarize the latest analysis." }));
    await waitFor(() => {
      expect(
        screen.getByText(/No Python analysis has been run for this event yet/i)
      ).toBeInTheDocument();
    });

    // Sign Out immediately clears conversation and returns to /login
    await user.click(screen.getByRole("button", { name: /Sign Out/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Enter Mock HR Workspace/i })).toBeInTheDocument();
    });

    // Sign back in on /hr/events/event_fresh_empty/assistant -> previous session chat is completely gone
    await user.click(screen.getByRole("button", { name: /Enter Mock HR Workspace/i }));
    await waitFor(() => {
      expect(screen.getByText(/No Event Analysis Run Yet/i)).toBeInTheDocument();
    });
    expect(
      within(screen.getByLabelText("Assistant conversation")).queryByText(
        "Summarize the latest analysis."
      )
    ).not.toBeInTheDocument();

    // Ask again, then trigger 401 expiry via auth handler -> wipes conversation & redirects to /login
    await user.click(screen.getByRole("button", { name: "Summarize the latest analysis." }));
    await waitFor(() => {
      expect(
        screen.getByText(/No Python analysis has been run for this event yet/i)
      ).toBeInTheDocument();
    });

    act(() => {
      getAuthHandlers().onUnauthorized();
    });
    await waitFor(() => {
      expect(screen.getByText(/Authentication Required/i)).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /Enter Mock HR Workspace/i }));
    await waitFor(() => {
      expect(screen.getByText(/No Event Analysis Run Yet/i)).toBeInTheDocument();
    });
    expect(
      within(screen.getByLabelText("Assistant conversation")).queryByText(
        "Summarize the latest analysis."
      )
    ).not.toBeInTheDocument();
  });

  it("restricts AI Assistant route behind HR authentication and 403 authorization", async () => {
    const user = userEvent.setup();

    renderAppAt("/hr/events/event_potluck_active/assistant");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Enter Mock HR Workspace/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Test 403 Non-HR/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Access Denied|HR Permissions Required/i })
      ).toBeInTheDocument();
    });
  });
});
