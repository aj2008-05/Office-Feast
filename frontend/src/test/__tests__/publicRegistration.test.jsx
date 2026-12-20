import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../../api/apiClient.js";
import { ApiError } from "../../api/httpClient.js";
import { mockApi } from "../../api/mockApi.js";
import { ENV } from "../../config/env.js";
import { resetMockDb, setMockFaults } from "../../mocks/mockDb.js";
import { PublicRegistrationPage } from "../../pages/public/PublicRegistrationPage.jsx";

function renderPublicRoute(eventId) {
  return render(
    <MemoryRouter initialEntries={[`/register/${eventId}`]}>
      <Routes>
        <Route path="/register/:eventId" element={<PublicRegistrationPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("Stage 5 Public Employee Registration & Dish Submission", () => {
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

  it("displays public event details, HR contact info, safety disclaimer, and zero HR navigation", async () => {
    renderPublicRoute("event_potluck_active");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Q1 Engineering & Ops Potluck" })).toBeInTheDocument();
    });

    expect(screen.getByText(/4th Floor Dining Lounge, Bengaluru/i)).toBeInTheDocument();
    expect(screen.getByText(/12:30 – 15:00 IST/i)).toBeInTheDocument();
    expect(screen.getByText("Meera Nair")).toBeInTheDocument();
    expect(screen.getByText("hr-events@officefeast.example.com")).toBeInTheDocument();
    expect(screen.getByText("9876543210")).toBeInTheDocument();
    expect(screen.getByText(/does not guarantee food safety/i)).toBeInTheDocument();

    // Never expose capacity limit or HR nav publicly
    expect(screen.queryByText(/25 max attending/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/HR Workspace/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Sign In/i })).not.toBeInTheDocument();
  });

  it("handles missing, Draft, Closed, Completed, expired Open events, and GET retry", async () => {
    // Missing event -> 404 Event Unavailable
    const { unmount: unmountMissing } = renderPublicRoute("nonexistent_event");
    await waitFor(() => {
      expect(screen.getByText(/Event Unavailable/i)).toBeInTheDocument();
    });
    unmountMissing();

    // Draft event -> 404 Event Unavailable (identical generic message)
    const { unmount: unmountDraft } = renderPublicRoute("event_draft_prep");
    await waitFor(() => {
      expect(screen.getByText(/Event Unavailable/i)).toBeInTheDocument();
    });
    unmountDraft();

    // Closed event -> shows details + Registrations Closed, no form
    const { unmount: unmountClosed } = renderPublicRoute("event_closed_review");
    await waitFor(() => {
      expect(screen.getByText(/Registrations Closed/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Submit Registration/i })).not.toBeInTheDocument();
    unmountClosed();

    // Completed event -> shows details + Event Completed, no form
    const { unmount: unmountDone } = renderPublicRoute("event_historical_done");
    await waitFor(() => {
      expect(screen.getByText(/Event Completed/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Submit Registration/i })).not.toBeInTheDocument();
    unmountDone();

    // Expired Open event -> shows Registration Deadline Passed, no form
    const expiredEvt = await mockApi.createEvent({
      eventName: "Expired Open Event",
      description: "Deadline passed while still Open.",
      eventDate: "2020-02-10",
      startTime: "12:00",
      endTime: "15:00",
      venue: "Hall",
      registrationDeadline: "2020-02-08T18:00:00Z",
      organiserName: "HR Lead",
      organiserEmail: "hr@example.com",
      status: "Draft",
    });
    // Force status Open with past deadline in mock DB directly
    const { getMockDb } = await import("../../mocks/mockDb.js");
    getMockDb().events[expiredEvt.data.eventId].status = "Open";

    const { unmount: unmountExpired } = renderPublicRoute(expiredEvt.data.eventId);
    await waitFor(() => {
      expect(screen.getByText(/Registration Deadline Passed/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /Submit Registration/i })).not.toBeInTheDocument();
    unmountExpired();

    // Transient GET error allows safe retry
    const user = userEvent.setup();
    setMockFaults({ forceApiFailure: true });
    renderPublicRoute("event_potluck_active");
    await waitFor(() => {
      expect(screen.getByText(/Could Not Load Event/i)).toBeInTheDocument();
    });
    setMockFaults({ forceApiFailure: false });
    await user.click(screen.getByRole("button", { name: /Try Again/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Submit Registration/i })).toBeInTheDocument();
    });
  });

  it("submits Attending without food (omits dishes) and clears hidden dish fields when switching to Not Attending", async () => {
    const user = userEvent.setup();
    const submitSpy = vi.spyOn(apiClient, "submitPublicRegistration");

    renderPublicRoute("event_potluck_active");
    await waitFor(() => {
      expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Full Name/i), "Nisha Rao");
    await user.click(screen.getByLabelText(/^Attending$/i));
    await user.click(screen.getByLabelText(/Yes, bringing food/i));
    expect(screen.getByText(/Dish #1/i)).toBeInTheDocument();

    // Switch to Not Attending -> clears hidden dish fields and sets bringingDish: false
    await user.click(screen.getByLabelText(/^Not Attending$/i));
    expect(screen.queryByText(/Dish #1/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Submit Registration/i }));

    await waitFor(() => {
      expect(screen.getByText(/Registration Confirmed/i)).toBeInTheDocument();
    });
    expect(submitSpy).toHaveBeenCalledWith("event_potluck_active", {
      employeeName: "Nisha Rao",
      rsvpStatus: "Not Attending",
      bringingDish: false,
    });

    // Submit another response: Attending without food
    await user.click(screen.getByRole("button", { name: /Submit Another Registration/i }));
    await user.type(screen.getByLabelText(/Full Name/i), "Karan Verma");
    await user.click(screen.getByLabelText(/^Attending$/i));
    await user.click(screen.getByRole("button", { name: /Submit Registration/i }));

    await waitFor(() => {
      expect(screen.getByText(/Registration Confirmed/i)).toBeInTheDocument();
    });
    expect(submitSpy).toHaveBeenLastCalledWith("event_potluck_active", {
      employeeName: "Karan Verma",
      rsvpStatus: "Attending",
      bringingDish: false,
    });
  });

  it("supports zero dishes with bringingDish=true, multiple dishes with tag deduplication, and 10-dish cap", async () => {
    const user = userEvent.setup();
    const submitSpy = vi.spyOn(apiClient, "submitPublicRegistration");

    renderPublicRoute("event_fresh_empty");
    await waitFor(() => {
      expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();
    });

    // 1. Test bringingDish: true with ZERO dishes (remove default dish card)
    await user.type(screen.getByLabelText(/Full Name/i), "Ritu Sen");
    await user.click(screen.getByLabelText(/^Attending$/i));
    await user.click(screen.getByLabelText(/Yes, bringing food/i));
    await user.click(screen.getByRole("button", { name: /Remove Dish 1/i }));
    expect(screen.getByText(/No dishes added yet/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Submit Registration/i }));
    await waitFor(() => {
      expect(screen.getByText(/Registration Confirmed/i)).toBeInTheDocument();
    });
    expect(submitSpy).toHaveBeenCalledWith("event_fresh_empty", {
      employeeName: "Ritu Sen",
      rsvpStatus: "Attending",
      bringingDish: true,
      dishes: [],
    });

    // 2. Test multiple dishes + tag deduplication + max 10 cap
    await user.click(screen.getByRole("button", { name: /Submit Another Registration/i }));
    await user.type(screen.getByLabelText(/Full Name/i), "Arjun Mehta");
    await user.click(screen.getByLabelText(/^Attending$/i));
    await user.click(screen.getByLabelText(/Yes, bringing food/i));

    // Fill Dish 1
    await user.type(screen.getByLabelText(/Dish Name/i), "Veg Biryani");
    await user.selectOptions(screen.getByLabelText(/Food Category/i), "Rice and Breads");
    await user.type(screen.getByLabelText(/Estimated Servings/i), "8");
    await user.selectOptions(screen.getByLabelText(/Dietary Classification/i), "Vegan");

    const ingredientsInput = screen.getByLabelText(/Declared Ingredients/i);
    await user.type(ingredientsInput, "  Basmati   Rice {Enter}");
    await user.type(ingredientsInput, "basmati rice{Enter}"); // duplicate ignored
    await user.type(ingredientsInput, "Mint{Enter}");

    // Add up to 10 dishes to verify cap
    for (let i = 2; i <= 10; i += 1) {
      await user.click(screen.getByRole("button", { name: /Add Another Dish/i }));
    }
    expect(screen.getByText(/Dish Contributions \(10\/10\)/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Add Another Dish/i })).toBeDisabled();
    expect(screen.getByText(/Maximum of 10 dishes per registration reached/i)).toBeInTheDocument();

    // Remove dishes 2..10, add Dish #2 and submit 2 dishes
    for (let i = 10; i >= 2; i -= 1) {
      await user.click(screen.getByRole("button", { name: `Remove Dish ${i}` }));
    }
    await user.click(screen.getByRole("button", { name: /Add Another Dish/i }));

    const dishNames = screen.getAllByLabelText(/Dish Name/i);
    const categories = screen.getAllByLabelText(/Food Category/i);
    const servings = screen.getAllByLabelText(/Estimated Servings/i);
    const diets = screen.getAllByLabelText(/Dietary Classification/i);
    const ingredients = screen.getAllByLabelText(/Declared Ingredients/i);

    await user.type(dishNames[1], "Mango Lassi");
    await user.selectOptions(categories[1], "Beverages");
    await user.type(servings[1], "6");
    await user.selectOptions(diets[1], "Vegetarian");
    await user.type(ingredients[1], "Yogurt{Enter}");

    await user.click(screen.getByRole("button", { name: /Submit Registration/i }));

    await waitFor(() => {
      expect(screen.getByText(/Registration Confirmed/i)).toBeInTheDocument();
    });
    expect(submitSpy).toHaveBeenLastCalledWith(
      "event_fresh_empty",
      expect.objectContaining({
        employeeName: "Arjun Mehta",
        bringingDish: true,
        dishes: [
          expect.objectContaining({
            dishName: "Veg Biryani",
            category: "Rice and Breads",
            ingredients: ["Basmati Rice", "Mint"],
            dietaryClassification: ["Vegan"],
            estimatedServings: 8,
          }),
          expect.objectContaining({
            dishName: "Mango Lassi",
            category: "Beverages",
            ingredients: ["Yogurt"],
            dietaryClassification: ["Vegetarian"],
            estimatedServings: 6,
          }),
        ],
      })
    );
  });

  it("validates required inputs, handles capacity full 409 then allows Not Attending, and permits identical names", async () => {
    const user = userEvent.setup();
    renderPublicRoute("event_capacity_full");

    await waitFor(() => {
      expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();
    });

    // Empty submit displays validation errors
    await user.click(screen.getByRole("button", { name: /Submit Registration/i }));
    expect(screen.getByText("Your name is required.")).toBeInTheDocument();
    expect(screen.getByText(/Select whether you are Attending or Not Attending/i)).toBeInTheDocument();

    // Attending on full event triggers 409 CAPACITY_FULL banner
    await user.type(screen.getByLabelText(/Full Name/i), "Neha Gupta"); // identical name also tested
    await user.click(screen.getByLabelText(/^Attending$/i));
    await user.click(screen.getByRole("button", { name: /Submit Registration/i }));

    await waitFor(() => {
      expect(screen.getByText(/Event Capacity Reached/i)).toBeInTheDocument();
    });

    // Switching to Not Attending succeeds while event is Open
    await user.click(screen.getByLabelText(/^Not Attending$/i));
    await user.click(screen.getByRole("button", { name: /Submit Registration/i }));

    await waitFor(() => {
      expect(screen.getByText(/Registration Confirmed/i)).toBeInTheDocument();
    });
  });

  it("prevents double-submit clicks and never auto-retries POST after an uncertain network failure", async () => {
    const user = userEvent.setup();

    const submitSpy = vi.spyOn(apiClient, "submitPublicRegistration").mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 40));
      throw new ApiError("Connection dropped", {
        status: 0,
        code: "SERVICE_UNAVAILABLE",
        isNetworkError: true,
      });
    });

    renderPublicRoute("event_potluck_active");
    await waitFor(() => {
      expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Full Name/i), "Tanya Kapoor");
    await user.click(screen.getByLabelText(/^Attending$/i));

    const submitBtn = screen.getByRole("button", { name: /Submit Registration/i });
    await user.dblClick(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Submission Outcome Uncertain/i)).toBeInTheDocument();
    });

    // Fired strictly once, zero automatic POST retries, form value preserved
    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByDisplayValue("Tanya Kapoor")).toBeInTheDocument();
  });
});
