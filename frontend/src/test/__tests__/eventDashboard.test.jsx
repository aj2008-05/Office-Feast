import { render, screen, waitFor, within } from "@testing-library/react";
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

describe("Stage 6 Individual Event Dashboard, Registration Management & Dish Management", () => {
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

  it("displays accurate live Overview metrics, category/dietary charts, duplicate banner, and empty-event states", async () => {
    const user = userEvent.setup();
    renderAppAt("/hr/events/event_potluck_active");
    await signInHrIfNeeded(user);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Q1 Engineering & Ops Potluck" })).toBeInTheDocument();
    });

    // Overview KPI metrics for event_potluck_active seed (6 regs: 5 attending, 1 not attending, 3 bringing food; 4 dishes; 5 servings; 20/25 capacity remaining)
    const overviewSection = screen.getByLabelText("Event Overview Metrics");
    expect(within(overviewSection).getByText("Total Registrations")).toBeInTheDocument();
    expect(within(overviewSection).getByText("Attending Employees")).toBeInTheDocument();
    expect(within(overviewSection).getByText("Not Attending")).toBeInTheDocument();
    expect(within(overviewSection).getByText("Remaining Capacity")).toBeInTheDocument();
    expect(within(overviewSection).getByText("20")).toBeInTheDocument();
    expect(within(overviewSection).getByText("5 of 25 attending spots filled")).toBeInTheDocument();
    expect(within(overviewSection).getByText("Employees Bringing Food")).toBeInTheDocument();
    expect(within(overviewSection).getByText("Total Dishes")).toBeInTheDocument();
    expect(within(overviewSection).getByText("Estimated Servings")).toBeInTheDocument();

    // Category & dietary distributions
    expect(screen.getByText(/Food Category Distribution/i)).toBeInTheDocument();
    expect(screen.getByText(/Dietary Classification & Preferences/i)).toBeInTheDocument();
    expect(screen.getByText(/Possible Duplicate Submissions for HR Review/i)).toBeInTheDocument();

    // Stage 7 active Analysis tab & Stage 8 reserved indicator without interactive button
    expect(screen.getByRole("link", { name: /^Analysis$/i })).toBeInTheDocument();
    expect(screen.getByText("AI Assistant (Stage 8)")).toBeInTheDocument();

    // Navigate to fresh empty event and verify empty states across tabs
    await user.click(screen.getByRole("link", { name: /^Events$/i }));
    await waitFor(() => {
      expect(screen.getByText("February Welcome Social")).toBeInTheDocument();
    });
    const emptyLink = screen
      .getAllByRole("link", { name: /^Manage$/i })
      .find((link) => link.getAttribute("href") === "/hr/events/event_fresh_empty");
    await user.click(emptyLink);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "February Welcome Social" })).toBeInTheDocument();
    });
    expect(
      within(screen.getByLabelText("Event Overview Metrics")).getByText("Unlimited")
    ).toBeInTheDocument();
    expect(screen.getByText("No dishes submitted yet")).toBeInTheDocument();
    expect(screen.getByText("No registrations received yet")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: /Registrations/i }));
    await waitFor(() => {
      expect(screen.getByText("No employee registrations yet")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("link", { name: /Dishes/i }));
    await waitFor(() => {
      expect(screen.getByText("No dishes submitted yet")).toBeInTheDocument();
    });
  });

  it("collects all paginated API pages for metrics and supports search, filtering, and multi-page UI pagination", async () => {
    const user = userEvent.setup();

    // Seed 14 registrations and 12 dishes into event_fresh_empty so both > 10 page size and cursor paging exercise multiple pages
    const db = getMockDb();
    for (let i = 1; i <= 14; i += 1) {
      const regId = `reg_bulk_${String(i).padStart(2, "0")}`;
      const ts = `2026-12-19T10:${String(i).padStart(2, "0")}:00Z`;
      db.registrations[regId] = {
        registrationId: regId,
        eventId: "event_fresh_empty",
        employeeName: `Bulk Employee ${i}`,
        department: i <= 7 ? "Engineering" : "Operations",
        rsvpStatus: i === 14 ? "Not Attending" : "Attending",
        bringingDish: i <= 12,
        dietaryPreferences: i % 2 === 0 ? ["Vegan"] : ["Vegetarian"],
        allergies: i === 1 ? ["Peanuts"] : [],
        createdAt: ts,
        updatedAt: ts,
      };
      if (i <= 12) {
        const dishId = `dish_bulk_${String(i).padStart(2, "0")}`;
        db.dishes[dishId] = {
          dishId,
          eventId: "event_fresh_empty",
          registrationId: regId,
          dishName: i === 1 ? "Special Walnut Brownie" : `Potluck Dish ${i}`,
          category: i <= 6 ? "Main Course" : "Desserts",
          ingredients: i === 1 ? ["Walnuts", "Cocoa"] : ["Ingredient A"],
          declaredAllergens: i === 1 ? ["Tree Nuts"] : [],
          estimatedServings: 4,
          dietaryClassification: i % 2 === 0 ? ["Vegan"] : ["Vegetarian"],
          createdAt: ts,
          updatedAt: ts,
        };
      }
    }
    db.events.event_fresh_empty._internal.attendanceCount = 13;
    persistMockDb();

    // Force API page limit=4 so collectAllPages must traverse 4 cursor pages for registrations and 3 for dishes
    const listRegsSpy = vi
      .spyOn(apiClient, "listEventRegistrations")
      .mockImplementation((eventId, params) =>
        mockApi.listEventRegistrations(eventId, { ...params, limit: 4 })
      );
    const listDishesSpy = vi
      .spyOn(apiClient, "listEventDishes")
      .mockImplementation((eventId, params) =>
        mockApi.listEventDishes(eventId, { ...params, limit: 5 })
      );

    renderAppAt("/hr/events/event_fresh_empty");
    await signInHrIfNeeded(user);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "February Welcome Social" })).toBeInTheDocument();
    });

    // Overview KPIs must reflect all 14 registrations, 13 attending, 12 dishes, and 48 servings across every cursor page
    expect(listRegsSpy).toHaveBeenCalledTimes(4);
    expect(listDishesSpy).toHaveBeenCalledTimes(3);
    const overviewSection = screen.getByLabelText("Event Overview Metrics");
    expect(within(overviewSection).getByText("14")).toBeInTheDocument();
    expect(within(overviewSection).getByText("13")).toBeInTheDocument();
    expect(within(overviewSection).getByText("48")).toBeInTheDocument();

    // Registrations tab UI pagination + search/filtering
    await user.click(screen.getByRole("link", { name: /Registrations/i }));
    await waitFor(() => {
      expect(screen.getByText(/Page 1 of 2/i)).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /Next/i }));
    expect(screen.getByText(/Page 2 of 2/i)).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Bulk Employee 4")).toBeInTheDocument();

    // Filter by Department = Operations + Search
    await user.selectOptions(screen.getByLabelText(/Department/i), "Operations");
    expect(within(screen.getByRole("table")).getByText("Bulk Employee 14")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/RSVP Status/i), "Not Attending");
    expect(screen.getByText(/Showing 1 matching of 14 registrations/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Clear Filters/i }));

    // Dishes tab UI pagination + category filter + search
    await user.click(screen.getByRole("link", { name: /Dishes/i }));
    await waitFor(() => {
      expect(screen.getByText(/Page 1 of 2/i)).toBeInTheDocument();
    });
    await user.selectOptions(screen.getByLabelText(/Food Category/i), "Desserts");
    expect(screen.getByText(/Showing 6 matching of 12 dishes/i)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/Food Category/i), "ALL");
    await user.type(screen.getByLabelText(/Search Dishes/i), "Tree Nuts");
    expect(within(screen.getByRole("table")).getByText("Special Walnut Brownie")).toBeInTheDocument();
  });

  it("enforces DISHES_EXIST until attached dishes are removed, supports partial registration/dish edits, and refreshes metrics", async () => {
    const user = userEvent.setup();
    const updateRegSpy = vi.spyOn(apiClient, "updateRegistration");
    const updateDishSpy = vi.spyOn(apiClient, "updateDish");

    renderAppAt("/hr/events/event_potluck_active/registrations");
    await signInHrIfNeeded(user);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Registration Management/i })).toBeInTheDocument();
    });

    // Rahul Sharma (reg_101) has dish_101 attached; attempting to mark Not Attending hits 409 DISHES_EXIST
    await user.click(screen.getByRole("button", { name: "Edit Rahul Sharma" }));
    const editDialog = screen.getByRole("dialog");
    await user.selectOptions(within(editDialog).getByLabelText(/RSVP Status/i), "Not Attending");
    expect(within(editDialog).getByText(/Attached Dishes Exist/i)).toBeInTheDocument();
    await user.click(within(editDialog).getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(within(editDialog).getByText(/Update rejected/i)).toBeInTheDocument();
    });
    expect(
      within(editDialog).getByText(/1 submitted dish still exist on this registration/i)
    ).toBeInTheDocument();
    await user.click(within(editDialog).getByRole("button", { name: /Cancel/i }));

    // Open Rahul Sharma detail modal -> edit dish first, then delete dish -> verify bringingDish intent preserved & metrics refresh
    await user.click(screen.getByRole("button", { name: "View Rahul Sharma" }));
    const detailDialog = screen.getByRole("dialog");
    expect(within(detailDialog).getByText("Paneer Butter Masala")).toBeInTheDocument();
    await user.click(within(detailDialog).getByRole("button", { name: /Edit Dish/i }));

    const dishModal = screen.getByRole("dialog");
    const servingsInput = within(dishModal).getByLabelText(/Estimated Servings/i);
    await user.clear(servingsInput);
    await user.type(servingsInput, "10");
    await user.clear(within(dishModal).getByLabelText(/Dish Notes/i));
    await user.click(within(dishModal).getByRole("button", { name: /Save Dish Changes/i }));

    await waitFor(() => {
      expect(updateDishSpy).toHaveBeenCalledWith("dish_101", {
        estimatedServings: 10,
        notes: null,
      });
    });

    // Now delete Paneer Butter Masala via Dishes tab -> confirm last-dish deletion keeps Rahul's bringingDish intent
    await user.click(screen.getByRole("link", { name: /Dishes/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Delete Paneer Butter Masala" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "Delete Paneer Butter Masala" }));
    const deleteDishDialog = screen.getByRole("dialog");
    expect(
      within(deleteDishDialog).getByText(/registration and food contribution intent flag will remain intact/i)
    ).toBeInTheDocument();
    await user.click(within(deleteDishDialog).getByRole("button", { name: "Delete Dish" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Delete Paneer Butter Masala" })).not.toBeInTheDocument();
    });

    // Return to Registrations tab: Rahul can now decline attendance sending rsvpStatus + bringingDish: false together
    await user.click(screen.getByRole("link", { name: /Registrations/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Edit Rahul Sharma" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "Edit Rahul Sharma" }));
    const retryEditDialog = screen.getByRole("dialog");
    await user.selectOptions(within(retryEditDialog).getByLabelText(/RSVP Status/i), "Not Attending");
    await user.clear(within(retryEditDialog).getByLabelText(/Department/i));
    await user.click(within(retryEditDialog).getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(updateRegSpy).toHaveBeenLastCalledWith("reg_101", {
        rsvpStatus: "Not Attending",
        bringingDish: false,
        department: null,
      });
    });
  });

  it("handles CAPACITY_FULL conflicts when editing Not Attending -> Attending, and cascades dish deletion on registration delete", async () => {
    const user = userEvent.setup();

    // Seed an extra Not Attending employee on event_capacity_full (currently 2/2 spots filled by Neha Gupta & Rohan Das)
    const db = getMockDb();
    db.registrations.reg_203 = {
      registrationId: "reg_203",
      eventId: "event_capacity_full",
      employeeName: "Kabir Mehta",
      department: "Design",
      rsvpStatus: "Not Attending",
      bringingDish: false,
      dietaryPreferences: [],
      allergies: [],
      createdAt: "2026-12-15T10:00:00Z",
      updatedAt: "2026-12-15T10:00:00Z",
    };
    persistMockDb();

    renderAppAt("/hr/events/event_capacity_full/registrations");
    await signInHrIfNeeded(user);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Edit Kabir Mehta" })).toBeInTheDocument();
    });

    // Editing Kabir from Not Attending -> Attending hits 409 CAPACITY_FULL
    await user.click(screen.getByRole("button", { name: "Edit Kabir Mehta" }));
    const kabirModal = screen.getByRole("dialog");
    await user.selectOptions(within(kabirModal).getByLabelText(/RSVP Status/i), "Attending");
    await user.click(within(kabirModal).getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(within(kabirModal).getByText(/reached participant capacity|full capacity/i)).toBeInTheDocument();
    });
    await user.click(within(kabirModal).getByRole("button", { name: /Cancel/i }));

    // Delete Neha Gupta (Attending with dish Jeera Rice): verify dialog explains cascade dish deletion & freed seat
    await user.click(screen.getByRole("button", { name: "Delete Neha Gupta" }));
    const deleteDialog = screen.getByRole("dialog");
    expect(within(deleteDialog).getByText(/permanently delete all 1 associated dish/i)).toBeInTheDocument();
    expect(within(deleteDialog).getByText(/Jeera Rice/i)).toBeInTheDocument();
    await user.click(
      within(deleteDialog).getByRole("button", { name: /Delete Registration & 1 Dish/i })
    );

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Edit Neha Gupta" })).not.toBeInTheDocument();
    });

    // Now Kabir can be updated to Attending because 1 seat opened
    await user.click(screen.getByRole("button", { name: "Edit Kabir Mehta" }));
    const retryModal = screen.getByRole("dialog");
    await user.selectOptions(within(retryModal).getByLabelText(/RSVP Status/i), "Attending");
    await user.click(within(retryModal).getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(screen.getByText(/Registration updated/i)).toBeInTheDocument();
    });

    // Check Overview confirms 2 attending (Rohan + Kabir) -> 2 of 2 filled, 0 remaining, 0 dishes left!
    await user.click(screen.getByRole("link", { name: /Overview/i }));
    await waitFor(() => {
      expect(screen.getByText("2 of 2 attending spots filled")).toBeInTheDocument();
    });
    expect(screen.getByText("No dishes submitted yet")).toBeInTheDocument();
  });

  it("enforces Completed event read-only restrictions and protects sub-routes behind HR authentication", async () => {
    const user = userEvent.setup();

    // Unauthenticated access to HR Registrations tab redirects to /login
    renderAppAt("/hr/events/event_historical_done/registrations");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Enter Mock HR Workspace/i })).toBeInTheDocument();
    });

    // Sign in and inspect Completed event (event_historical_done)
    await signInHrIfNeeded(user);
    await waitFor(() => {
      expect(screen.getByText(/Read-Only Completed Archive/i)).toBeInTheDocument();
    });

    // View works, Edit/Delete are disabled/omitted in Completed Registrations
    expect(screen.getByRole("button", { name: "View Sana Ali" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Sana Ali" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete Sana Ali" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "View Sana Ali" }));
    const viewDialog = screen.getByRole("dialog");
    expect(within(viewDialog).queryByRole("button", { name: /Edit Registration/i })).not.toBeInTheDocument();
    expect(within(viewDialog).queryByRole("button", { name: /Delete Registration/i })).not.toBeInTheDocument();
    await user.click(within(viewDialog).getByRole("button", { name: "Close" }));

    // Edit/Delete also omitted on Completed Dishes tab
    await user.click(screen.getByRole("link", { name: /Dishes/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "View Veg Pulao" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Edit Veg Pulao" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete Veg Pulao" })).not.toBeInTheDocument();
  });

  it("handles DATA_CHANGED snapshot retries and 403 non-HR authorization on event sub-routes", async () => {
    const user = userEvent.setup();

    // Force getEventDetails to return stale then updated timestamps repeatedly to trigger DATA_CHANGED
    const originalGetEventDetails = mockApi.getEventDetails.bind(mockApi);
    let callCount = 0;
    const detailsSpy = vi.spyOn(apiClient, "getEventDetails").mockImplementation(async (eventId) => {
      callCount += 1;
      const res = await originalGetEventDetails(eventId);
      return {
        ...res,
        data: {
          ...res.data,
          updatedAt: `2026-12-20T00:00:0${callCount}Z`,
        },
      };
    });

    renderAppAt("/hr/events/event_potluck_active");
    await signInHrIfNeeded(user);

    await waitFor(() => {
      expect(screen.getByText(/Event data changed repeatedly while loading/i)).toBeInTheDocument();
    });

    // Restore consistent details and click Retry -> loads cleanly
    detailsSpy.mockImplementation((eventId) => originalGetEventDetails(eventId));
    await user.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Q1 Engineering & Ops Potluck" })).toBeInTheDocument();
    });

    // Sign out and attempt non-HR login while deep-linked to /hr/events/.../dishes -> Access Denied
    await user.click(screen.getByRole("button", { name: /Sign Out/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Test 403 Non-HR/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: /Test 403 Non-HR/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Access Denied|HR Permissions Required/i })).toBeInTheDocument();
    });
  });
});
