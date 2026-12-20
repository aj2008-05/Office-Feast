import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../../api/apiClient.js";
import { mockApi } from "../../api/mockApi.js";
import { AuthProvider } from "../../auth/AuthContext.jsx";
import { ProtectedRoute } from "../../auth/ProtectedRoute.jsx";
import { HrLayout } from "../../components/layout/HrLayout.jsx";
import { ToastContainer } from "../../components/ui/ToastContainer.jsx";
import { ENV } from "../../config/env.js";
import { useAuth } from "../../hooks/useAuth.js";
import { resetMockDb, setMockFaults } from "../../mocks/mockDb.js";
import { AccessDeniedPage } from "../../pages/auth/AccessDeniedPage.jsx";
import { LoginPage } from "../../pages/auth/LoginPage.jsx";
import { CreateEventPage } from "../../pages/hr/CreateEventPage.jsx";
import { EditEventPage } from "../../pages/hr/EditEventPage.jsx";
import { EventDetailsPage } from "../../pages/hr/EventDetailsPage.jsx";
import { HrEventsPage } from "../../pages/hr/HrEventsPage.jsx";
import { PublicRegistrationPage } from "../../pages/public/PublicRegistrationPage.jsx";
import { ToastProvider } from "../../state/ToastContext.jsx";
import { UnsavedChangesProvider } from "../../state/UnsavedChangesContext.jsx";

function AutoSignInWrapper({ children }) {
  const { isAuthenticated, signInMock } = useAuth();
  if (!isAuthenticated && signInMock) {
    return (
      <button type="button" onClick={() => signInMock({ forbidden: false })}>
        Sign In HR Test
      </button>
    );
  }
  return children;
}

function renderHrApp(initialEntries, { pageLimit = 25, autoSignIn = true } = {}) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <UnsavedChangesProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/access-denied" element={<AccessDeniedPage />} />
              <Route path="/register/:eventId" element={<PublicRegistrationPage />} />
              <Route element={<ProtectedRoute />}>
                <Route element={<HrLayout />}>
                  <Route path="/hr/events" element={<HrEventsPage pageLimit={pageLimit} />} />
                  <Route path="/hr/events/new" element={<CreateEventPage />} />
                  <Route path="/hr/events/:eventId" element={<EventDetailsPage />} />
                  <Route path="/hr/events/:eventId/edit" element={<EditEventPage />} />
                </Route>
              </Route>
            </Routes>
            {autoSignIn && <AutoSignInWrapper>{null}</AutoSignInWrapper>}
            <ToastContainer />
          </AuthProvider>
        </UnsavedChangesProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

async function signInFromLogin(user) {
  const mockBtn = screen.queryByRole("button", { name: /Enter Mock HR Workspace/i });
  if (mockBtn) {
    await user.click(mockBtn);
    return;
  }
  const helperBtn = screen.queryByRole("button", { name: /Sign In HR Test/i });
  if (helperBtn) {
    await user.click(helperBtn);
  }
}

describe("Stage 4 HR Home Dashboard, Event Creation & Event Management", () => {
  const originalUseMock = ENV.useMockApi;

  beforeEach(() => {
    ENV.useMockApi = true;
    resetMockDb("default");
  });

  afterEach(() => {
    ENV.useMockApi = originalUseMock;
    setMockFaults({ forceApiFailure: false, forceAssistantUnavailable: false });
    vi.restoreAllMocks();
  });

  it("displays loading, empty, error+retry, status filtering, client-side search, and cursor pagination", async () => {
    const user = userEvent.setup();
    const listSpy = vi.spyOn(apiClient, "listEvents");

    renderHrApp(["/hr/events"], { pageLimit: 2 });
    await signInFromLogin(user);

    // First page loads 2 of 6 events
    await waitFor(() => {
      expect(screen.getByText(/Showing 2 of 2 loaded events \(more available\)/i)).toBeInTheDocument();
    });

    // Search while more pages remain displays hint + Load All Remaining
    await user.type(screen.getByLabelText("Search events"), "Winter");
    await waitFor(() => {
      expect(screen.getByText(/Searching currently loaded events/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Load All Remaining/i }));
    await waitFor(() => {
      expect(screen.getByText("Winter Harvest Potluck 2026")).toBeInTheDocument();
    });

    // Verify listEvents never received an invented search query parameter
    for (const call of listSpy.mock.calls) {
      expect(call[0]).not.toHaveProperty("search");
      expect(call[0]).not.toHaveProperty("q");
    }

    // Status filter passes exact status enum
    await user.click(screen.getByRole("button", { name: /Clear search/i }));
    await user.click(screen.getByRole("button", { name: "Draft" }));
    await waitFor(() => {
      expect(screen.getByText("Spring Cultural Lunch")).toBeInTheDocument();
    });
    expect(listSpy).toHaveBeenLastCalledWith({ limit: 2, status: "Draft" });

    // Error state & retry recovery
    setMockFaults({ forceApiFailure: true });
    await user.click(screen.getByRole("button", { name: /Refresh/i }));
    await waitFor(() => {
      expect(screen.getByText(/Could not load events/i)).toBeInTheDocument();
    });

    setMockFaults({ forceApiFailure: false });
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByText("Spring Cultural Lunch")).toBeInTheDocument();
    });

    // Empty state when no events exist
    resetMockDb("empty");
    await user.click(screen.getByRole("button", { name: "All" }));
    await waitFor(() => {
      expect(screen.getByText(/No potluck events yet/i)).toBeInTheDocument();
    });
  });

  it("creates an event in IST converting deadline to UTC, validates fields, and prevents duplicate submission", async () => {
    const user = userEvent.setup();
    resetMockDb("empty");

    const originalCreate = apiClient.createEvent.bind(apiClient);
    const createSpy = vi.spyOn(apiClient, "createEvent").mockImplementation(async (payload) => {
      await new Promise((r) => setTimeout(r, 40));
      return originalCreate(payload);
    });

    renderHrApp(["/hr/events/new"]);
    await signInFromLogin(user);

    // Submit empty form shows validation errors
    await user.click(screen.getByRole("button", { name: /Save Event as Draft/i }));
    expect(screen.getByText("Event name is required.")).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    // Fill valid event form (12 Jan 2027 23:30 IST -> 2027-01-12T18:00:00Z)
    await user.type(screen.getByLabelText(/Event Name/i), "Diwali Feast");
    await user.type(screen.getByLabelText(/Description/i), "Team potluck celebration.");
    await user.type(screen.getByLabelText(/Venue/i), "Main Cafeteria");

    await user.clear(screen.getByLabelText(/Event Date \(IST\)/i));
    await user.type(screen.getByLabelText(/Event Date \(IST\)/i), "2027-01-15");

    await user.clear(screen.getByLabelText(/Registration Deadline Date \(IST\)/i));
    await user.type(screen.getByLabelText(/Registration Deadline Date \(IST\)/i), "2027-01-12");
    await user.clear(screen.getByLabelText(/Registration Deadline Time \(IST\)/i));
    await user.type(screen.getByLabelText(/Registration Deadline Time \(IST\)/i), "23:30");

    expect(screen.getByText("2027-01-12T18:00:00Z")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Organiser Name/i), "Meera Nair");
    await user.type(screen.getByLabelText(/Organiser Contact Email/i), "meera@example.com");

    // Select Create & Open Immediately
    await user.click(screen.getByLabelText(/Create & Open Immediately/i));

    const submitBtn = screen.getByRole("button", { name: /Create & Open Event/i });
    await user.dblClick(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Diwali Feast" })).toBeInTheDocument();
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        eventName: "Diwali Feast",
        registrationDeadline: "2027-01-12T18:00:00Z",
        status: "Open",
      })
    );
  });

  it("edits an event with partial updates, capacity check, and unsaved changes warning", async () => {
    const user = userEvent.setup();
    const updateSpy = vi.spyOn(apiClient, "updateEvent");

    renderHrApp(["/hr/events/event_potluck_active/edit"]);
    await signInFromLogin(user);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Q1 Engineering & Ops Potluck")).toBeInTheDocument();
    });

    // Lower capacity below current 5 confirmed attending -> client validation stops
    const maxInput = screen.getByLabelText(/Maximum Attending Capacity/i);
    await user.clear(maxInput);
    await user.type(maxInput, "2");
    await user.click(screen.getByRole("button", { name: /Save Changes/i }));
    expect(screen.getByText(/cannot be below current confirmed attendance \(5\)/i)).toBeInTheDocument();

    // Unsaved changes Cancel confirmation dialog
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/Discard unsaved changes\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Keep Editing/i }));

    // Restore valid capacity, clear optional phone (sends null), update venue
    await user.clear(maxInput);
    await user.type(maxInput, "30");
    await user.clear(screen.getByLabelText(/Organiser Phone/i));
    const venueInput = screen.getByLabelText(/Venue/i);
    await user.clear(venueInput);
    await user.type(venueInput, "5th Floor Atrium");

    await user.click(screen.getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(screen.getByText("5th Floor Atrium")).toBeInTheDocument();
    });

    expect(updateSpy).toHaveBeenCalledWith("event_potluck_active", {
      venue: "5th Floor Atrium",
      organiserPhone: null,
      maxParticipants: 30,
    });
  });

  it("enforces lifecycle transitions, read-only Completed mode, Copy Link, and Draft/Closed deletion", async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    renderHrApp(["/hr/events/event_draft_prep"]);
    await signInFromLogin(user);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Spring Cultural Lunch" })).toBeInTheDocument();
    });

    // Draft -> Open
    await user.click(screen.getByRole("button", { name: /Open Registration/i }));
    await waitFor(() => {
      expect(screen.getByText(/Live — Accepting employee registrations/i)).toBeInTheDocument();
    });

    // Delete button is hidden while Open
    expect(screen.queryByRole("button", { name: /Delete Event/i })).not.toBeInTheDocument();

    // Copy public link shows toast feedback
    await user.click(screen.getByRole("button", { name: /Copy Link/i }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining("/register/event_draft_prep")
      );
      expect(screen.getByText(/Public registration link copied/i)).toBeInTheDocument();
    });

    // Open -> Closed (cannot mark Completed yet because eventDate is 2027)
    await user.click(screen.getByRole("button", { name: /Close Registration/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Mark Event Completed/i })).toBeDisabled();
    });

    // Delete Closed event with explicit cascade confirmation dialog
    await user.click(screen.getByRole("button", { name: /Delete Event/i }));
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(/all associated employee registrations, all submitted dishes/i)
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /Delete Event & All Records/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Potluck Events" })).toBeInTheDocument();
    });
    expect(screen.queryByText("Spring Cultural Lunch")).not.toBeInTheDocument();
  });

  it("completes a past Closed event and keeps Completed events read-only", async () => {
    const user = userEvent.setup();
    renderHrApp(["/hr/events/event_closed_review"]);
    await signInFromLogin(user);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Finance Year-End Feast" })).toBeInTheDocument();
    });

    // Backdate event via Edit so its end time has passed
    await user.click(screen.getByRole("button", { name: /Edit Event/i }));
    await waitFor(() => {
      expect(screen.getByDisplayValue("Finance Year-End Feast")).toBeInTheDocument();
    });
    const dateInput = screen.getByLabelText(/Event Date \(IST\)/i);
    await user.clear(dateInput);
    await user.type(dateInput, "2026-11-10");
    const dlDate = screen.getByLabelText(/Registration Deadline Date \(IST\)/i);
    await user.clear(dlDate);
    await user.type(dlDate, "2026-11-08");
    await user.click(screen.getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Mark Event Completed/i })).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: /Mark Event Completed/i }));

    await waitFor(() => {
      expect(screen.getByText(/Read-Only Completed Archive/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Edit Event/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Delete Event/i })).not.toBeInTheDocument();
  });

  it("keeps Draft events hidden (404) on public registration link", async () => {
    renderHrApp(["/register/event_draft_prep"], { autoSignIn: false });
    await waitFor(() => {
      expect(screen.getByText(/Event Unavailable/i)).toBeInTheDocument();
    });
  });

  it("handles server 409 CAPACITY_FULL on edit, blocked expired Draft opening, and Copy Link failure toast", async () => {
    const user = userEvent.setup();
    // Simulate clipboard API rejection
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("Clipboard blocked")) },
      configurable: true,
    });
    document.execCommand = vi.fn().mockReturnValue(false);

    // Copy Link failure toast on Event Details
    renderHrApp(["/hr/events/event_potluck_active"]);
    await signInFromLogin(user);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Q1 Engineering & Ops Potluck" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /Copy Link/i }));
    await waitFor(() => {
      expect(screen.getByText(/Copy failed/i)).toBeInTheDocument();
    });

    // Server 409 CAPACITY_FULL surfaced in EditEventPage alert banner
    vi.spyOn(apiClient, "updateEvent").mockRejectedValueOnce(
      Object.assign(new Error("Capacity cannot be below confirmed attendance."), {
        status: 409,
        code: "CAPACITY_FULL",
      })
    );
    await user.click(screen.getByRole("button", { name: /Edit Event/i }));
    await waitFor(() => {
      expect(screen.getByDisplayValue("Q1 Engineering & Ops Potluck")).toBeInTheDocument();
    });
    const maxInput = screen.getByLabelText(/Maximum Attending Capacity/i);
    await user.clear(maxInput);
    await user.type(maxInput, "10");
    await user.click(screen.getByRole("button", { name: /Save Changes/i }));
    await waitFor(() => {
      expect(screen.getByText(/Capacity cannot be below confirmed attendance/i)).toBeInTheDocument();
    });
  });

  it("blocks opening a Draft event whose deadline has already expired", async () => {
    const user = userEvent.setup();
    const created = await mockApi.createEvent({
      eventName: "Expired Draft",
      description: "Deadline in past.",
      eventDate: "2020-01-15",
      startTime: "12:00",
      endTime: "15:00",
      venue: "Hall",
      registrationDeadline: "2020-01-12T18:00:00Z",
      organiserName: "HR",
      organiserEmail: "hr@example.com",
      status: "Draft",
    });

    // Render using test harness and sign in first
    renderHrApp([`/hr/events/${created.data.eventId}`]);
    await signInFromLogin(user);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Expired Draft" })).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Open Registration/i })).toBeDisabled();
    expect(
      screen.getByText(/Update the registration deadline to a future IST date and time/i)
    ).toBeInTheDocument();
  });
});
