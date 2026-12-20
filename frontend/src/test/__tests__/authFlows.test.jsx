import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../auth/AuthContext.jsx";
import { ProtectedRoute } from "../../auth/ProtectedRoute.jsx";
import { httpRequest } from "../../api/httpClient.js";
import { HrLayout } from "../../components/layout/HrLayout.jsx";
import { ENV } from "../../config/env.js";
import { useAuth } from "../../hooks/useAuth.js";
import { AccessDeniedPage } from "../../pages/auth/AccessDeniedPage.jsx";
import { AuthCallbackPage } from "../../pages/auth/AuthCallbackPage.jsx";
import { LoginPage } from "../../pages/auth/LoginPage.jsx";
import { DemoPage } from "../../pages/DemoPage.jsx";
import { PublicRegistrationPage } from "../../pages/public/PublicRegistrationPage.jsx";
import { ToastProvider } from "../../state/ToastContext.jsx";

function makeJwt(payload) {
  const encode = (obj) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${encode({ alg: "RS256", typ: "JWT" })}.${encode(payload)}.sig`;
}

function ProtectedHarness({ cleanupSpy, onTrigger401, onTrigger403 }) {
  const { registerSessionCleanup, signInMock } = useAuth();

  if (cleanupSpy) {
    registerSessionCleanup(cleanupSpy);
  }

  return (
    <div>
      <h1>HR Protected Test Panel</h1>
      <button type="button" onClick={() => signInMock({ expiresInMs: 1500 })}>
        Short Session
      </button>
      {onTrigger401 && (
        <button type="button" onClick={onTrigger401}>
          Trigger 401
        </button>
      )}
      {onTrigger403 && (
        <button type="button" onClick={onTrigger403}>
          Trigger 403
        </button>
      )}
    </div>
  );
}

function renderWithRouter(initialEntries, extraProps = {}) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/demo" element={<DemoPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/access-denied" element={<AccessDeniedPage />} />
            <Route path="/register/:eventId" element={<PublicRegistrationPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<HrLayout />}>
                <Route path="/hr/events" element={<ProtectedHarness {...extraProps} />} />
                <Route path="/hr/events/new" element={<div>Create Event Route</div>} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("Stage 3 Authentication, PKCE, Protected Routes & Session Lifecycle", () => {
  const originalUseMock = ENV.useMockApi;
  const originalApiBaseUrl = ENV.apiBaseUrl;
  const originalCognitoDomain = ENV.cognitoDomain;
  const originalClientId = ENV.cognitoClientId;
  const originalRedirectUri = ENV.cognitoRedirectUri;

  beforeEach(() => {
    ENV.useMockApi = true;
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    ENV.useMockApi = originalUseMock;
    ENV.apiBaseUrl = originalApiBaseUrl;
    ENV.cognitoDomain = originalCognitoDomain;
    ENV.cognitoClientId = originalClientId;
    ENV.cognitoRedirectUri = originalRedirectUri;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("blocks unauthenticated users from protected HR routes and preserves return path after mock HR sign-in", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/hr/events/new"]);

    expect(screen.getByRole("heading", { name: /HR Organiser Sign-In/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Enter Mock HR Workspace/i }));
    expect(screen.getByText("Create Event Route")).toBeInTheDocument();
  });

  it("routes non-HR users to Access Denied (403) and cleans up on sign out", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/login"]);

    await user.click(screen.getByRole("button", { name: /Test 403 Non-HR/i }));
    expect(screen.getByRole("heading", { name: /Access Denied \(403 Forbidden\)/i })).toBeInTheDocument();
    expect(screen.getByText(/employee\.demo@officefeast\.local/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Sign Out and Return to Login/i }));
    expect(screen.getByRole("heading", { name: /HR Organiser Sign-In/i })).toBeInTheDocument();
    expect(screen.getByText(/^Signed Out$/i)).toBeInTheDocument();
  });

  it("handles logout from HrLayout, fires session cleanup hooks, and keeps tokens out of web storage", async () => {
    const user = userEvent.setup();
    const cleanupSpy = vi.fn();
    renderWithRouter(["/hr/events"], { cleanupSpy });

    await user.click(screen.getByRole("button", { name: /Enter Mock HR Workspace/i }));
    expect(screen.getByRole("heading", { name: /HR Protected Test Panel/i })).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.getItem("office_feast_pkce_handshake")).toBeNull();

    await user.click(screen.getByRole("button", { name: /Sign Out/i }));
    expect(cleanupSpy).toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: /HR Organiser Sign-In/i })).toBeInTheDocument();
    expect(screen.getByText(/^Signed Out$/i)).toBeInTheDocument();
  });

  it("automatically signs out when an in-memory session expires", async () => {
    vi.useFakeTimers();
    renderWithRouter(["/hr/events"]);

    await act(async () => {
      screen.getByRole("button", { name: /Enter Mock HR Workspace/i }).click();
    });
    expect(screen.getByRole("heading", { name: /HR Protected Test Panel/i })).toBeInTheDocument();

    await act(async () => {
      screen.getByRole("button", { name: /Short Session/i }).click();
    });

    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.getByRole("heading", { name: /HR Organiser Sign-In/i })).toBeInTheDocument();
    expect(screen.getByText(/Session Expired/i)).toBeInTheDocument();
  });

  it("clears session on 401 and routes to /access-denied on 403 from backend API responses", async () => {
    const user = userEvent.setup();
    ENV.apiBaseUrl = "https://api.example.com";

    const trigger401 = async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false, error: "UNAUTHENTICATED", message: "Expired" }), {
          status: 401,
        })
      );
      await httpRequest("/hr/events", { requiresAuth: true }).catch(() => {});
    };

    const trigger403 = async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Forbidden" }), { status: 403 })
      );
      await httpRequest("/hr/events", { requiresAuth: true }).catch(() => {});
    };

    renderWithRouter(["/hr/events"], { onTrigger401: trigger401, onTrigger403: trigger403 });

    await user.click(screen.getByRole("button", { name: /Enter Mock HR Workspace/i }));
    await user.click(screen.getByRole("button", { name: /Trigger 401/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /HR Organiser Sign-In/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Authentication Required/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Enter Mock HR Workspace/i }));
    await user.click(screen.getByRole("button", { name: /Trigger 403/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Access Denied \(403 Forbidden\)/i })).toBeInTheDocument();
    });
  });

  it("exchanges Cognito PKCE callback code in memory and removes handshake state", async () => {
    ENV.cognitoDomain = "https://auth.example.com";
    ENV.cognitoClientId = "client_123";
    ENV.cognitoRedirectUri = "http://localhost:5173/auth/callback";

    sessionStorage.setItem(
      "office_feast_pkce_handshake",
      JSON.stringify({
        state: "state_xyz",
        codeVerifier: "verifier_abc",
        returnTo: "/hr/events/new",
        createdAt: Date.now(),
      })
    );

    const validAccessToken = makeJwt({
      token_use: "access",
      sub: "hr_sub_1",
      username: "meera.hr",
      "cognito:groups": ["HR"],
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: validAccessToken }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    renderWithRouter(["/auth/callback?code=auth_code_1&state=state_xyz"]);

    await waitFor(() => {
      expect(screen.getByText("Create Event Route")).toBeInTheDocument();
    });

    expect(sessionStorage.getItem("office_feast_pkce_handshake")).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("isolates new accounts from HR even with a saved HR destination", async () => {
    ENV.cognitoDomain = "https://auth.example.com";
    ENV.cognitoClientId = "demo_client";
    ENV.cognitoRedirectUri = "http://localhost:5173/auth/callback";
    sessionStorage.setItem("office_feast_pkce_handshake", JSON.stringify({
      state: "demo", codeVerifier: "test_verifier", returnTo: "/hr/events/new", createdAt: Date.now(),
    }));
    const token = makeJwt({
      token_use: "access", sub: "judge", client_id: ENV.cognitoClientId,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const request = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: token }), { status: 200 })
    );
    renderWithRouter(["/auth/callback?code=demo_code&state=demo"]);
    expect(await screen.findByText("Office Feast · Demo")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Event name"), "Judge lunch");
    await user.click(screen.getByRole("button", { name: "Create Event" }));
    await user.type(screen.getByLabelText("Dish name"), "Rice");
    await user.click(screen.getByRole("button", { name: "Add RSVP" }));
    expect(screen.getByText(/1 ornament ·/)).toBeInTheDocument();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("rejects Cognito callback with mismatched state", async () => {
    sessionStorage.setItem(
      "office_feast_pkce_handshake",
      JSON.stringify({
        state: "expected_state",
        codeVerifier: "verifier_abc",
        returnTo: "/hr/events",
        createdAt: Date.now(),
      })
    );

    renderWithRouter(["/auth/callback?code=auth_code_1&state=wrong_state"]);

    await waitFor(() => {
      expect(screen.getByText(/Authentication Failed/i)).toBeInTheDocument();
    });
    expect(sessionStorage.getItem("office_feast_pkce_handshake")).toBeNull();
  });

  it("keeps public employee registration accessible without authentication", async () => {
    renderWithRouter(["/register/event_potluck_active"]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Q1 Engineering & Ops Potluck/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole("heading", { name: /HR Organiser Sign-In/i })).not.toBeInTheDocument();
  });
});
