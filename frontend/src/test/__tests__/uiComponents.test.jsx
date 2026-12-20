import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../auth/AuthContext.jsx";
import { ProtectedRoute } from "../../auth/ProtectedRoute.jsx";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog.jsx";
import { TagInput } from "../../components/ui/TagInput.jsx";
import { LoginPage } from "../../pages/auth/LoginPage.jsx";
import { PublicRegistrationPage } from "../../pages/public/PublicRegistrationPage.jsx";
import { ToastProvider } from "../../state/ToastContext.jsx";
import { AuthLayout } from "../../components/layout/AuthLayout.jsx";
import { PublicLayout } from "../../components/layout/PublicLayout.jsx";

it("remembers the snowfall setting across layouts", async () => {
  const user = userEvent.setup();
  const control = () => screen.getByRole("switch", { name: "Snowfall" });
  const login = render(<AuthLayout />);
  expect(control()).toBeChecked();
  await user.click(control());
  expect(control()).not.toBeChecked();
  login.unmount();
  render(<PublicLayout />);
  expect(control()).not.toBeChecked();
  await user.click(control());
  expect(control()).toBeChecked();
  localStorage.removeItem("office-feast-snowfall");
});

describe("Stage 2 core routing and UI primitives", () => {
  it("redirects unauthenticated HR routes to /login", () => {
    render(
      <MemoryRouter initialEntries={["/hr/events"]}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/hr/events" element={<div>Protected Events</div>} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { name: /HR Organiser Sign-In/i })).toBeInTheDocument();
  });

  it("renders public registration layout with zero HR dashboard links", async () => {
    render(
      <MemoryRouter initialEntries={["/register/event_potluck_active"]}>
        <Routes>
          <Route path="/register/:eventId" element={<PublicRegistrationPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText(/Event Registration/i)).toBeInTheDocument();
    expect(screen.queryByText(/HR Workspace/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Sign In/i })).not.toBeInTheDocument();
  });

  it("adds, deduplicates, and removes tags in TagInput", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(<TagInput label="Allergens" values={["Peanuts"]} onChange={handleChange} />);

    const input = screen.getByLabelText("Allergens");
    await user.type(input, "  milk  {Enter}");
    expect(handleChange).toHaveBeenCalledWith(["Peanuts", "milk"]);

    await user.click(screen.getByRole("button", { name: "Remove Peanuts" }));
    expect(handleChange).toHaveBeenCalledWith([]);
  });

  it("triggers onConfirm from ConfirmDialog", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        isOpen
        onClose={vi.fn()}
        onConfirm={onConfirm}
        title="Delete Event?"
        message="Permanent deletion."
        confirmLabel="Delete"
      />
    );

    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
