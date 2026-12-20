import { createContext, useCallback, useEffect, useRef, useState } from "react";
import { ENV, isCognitoConfigured } from "../config/env.js";
import { registerAuthHandlers } from "../api/httpClient.js";
import {
  buildCognitoLogoutUrl,
  clearPkceHandshake,
  completeCognitoCallback,
  startCognitoLogin,
} from "./cognitoClient.js";

export const AuthContext = createContext(null);

/**
 * Stores Cognito access tokens strictly in React memory (never localStorage or URLs).
 * Supports session expiry detection, 401/403 response handling, and clean cache/chat clearing.
 * Mock authentication is available ONLY in development builds when VITE_USE_MOCK_API=true.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authNotice, setAuthNotice] = useState(null); // { variant, title, message }
  const expiryTimerRef = useRef(null);
  const cleanupListenersRef = useRef(new Set());

  const runSessionCleanupHooks = useCallback(() => {
    for (const listener of cleanupListenersRef.current) {
      try {
        listener();
      } catch {
        // Ignore cleanup hook errors
      }
    }
  }, []);

  const registerSessionCleanup = useCallback((listener) => {
    cleanupListenersRef.current.add(listener);
    return () => {
      cleanupListenersRef.current.delete(listener);
    };
  }, []);

  const clearLocalSession = useCallback(
    (notice = null, { keepForbidden = false } = {}) => {
      if (expiryTimerRef.current) {
        clearTimeout(expiryTimerRef.current);
        expiryTimerRef.current = null;
      }
      clearPkceHandshake();
      runSessionCleanupHooks();
      setSession(null);
      if (!keepForbidden) {
        setIsForbidden(false);
      }
      setAuthNotice(notice);
    },
    [runSessionCleanupHooks]
  );

  const isSessionExpired = useCallback(() => {
    if (!session) return false;
    return typeof session.expiresAt === "number" && Date.now() >= session.expiresAt;
  }, [session]);

  const establishSession = useCallback(
    (nextSession) => {
      if (expiryTimerRef.current) {
        clearTimeout(expiryTimerRef.current);
      }
      setSession(nextSession);
      setIsForbidden(false);
      setAuthNotice(null);

      const msRemaining = Math.max(0, nextSession.expiresAt - Date.now());
      expiryTimerRef.current = setTimeout(() => {
        clearLocalSession({
          variant: "warning",
          title: "Session Expired",
          message: "Your HR session has expired. Please sign in again to continue.",
        });
      }, msRemaining);
    },
    [clearLocalSession]
  );

  useEffect(() => {
    registerAuthHandlers({
      getAccessToken: () => session?.accessToken || null,
      isSessionExpired,
      onUnauthorized: () => {
        clearLocalSession({
          variant: "warning",
          title: "Authentication Required",
          message: "Your session is no longer valid or has expired (401). Please sign in again.",
        });
      },
      onForbidden: () => {
        runSessionCleanupHooks();
        setSession(null);
        setIsForbidden(true);
      },
    });
  }, [session, isSessionExpired, clearLocalSession, runSessionCleanupHooks]);

  // Re-verify token expiry if tab regains focus after computer sleep
  useEffect(() => {
    if (!session) return undefined;
    const verifyOnFocus = () => {
      if (typeof session.expiresAt === "number" && Date.now() >= session.expiresAt) {
        clearLocalSession({
          variant: "warning",
          title: "Session Expired",
          message: "Your HR session expired while away. Please sign in again.",
        });
      }
    };
    window.addEventListener("focus", verifyOnFocus);
    return () => window.removeEventListener("focus", verifyOnFocus);
  }, [session, clearLocalSession]);

  useEffect(() => {
    return () => {
      if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
    };
  }, []);

  const signIn = useCallback(async (options = {}) => {
    setAuthNotice(null);
    setIsAuthenticating(true);
    try {
      await startCognitoLogin(options);
    } catch (error) {
      setIsAuthenticating(false);
      setAuthNotice({
        variant: "danger",
        title: "Unable to Start Sign-In",
        message: error.message || "Cognito Managed Login could not be started.",
      });
    }
  }, []);

  const handleAuthCallback = useCallback(
    async (searchString) => {
      setIsAuthenticating(true);
      try {
        const { session: nextSession, returnTo } = await completeCognitoCallback(searchString);
        establishSession(nextSession);
        return { ok: true, returnTo };
      } catch (error) {
        if (error.status === 403 || error.code === "FORBIDDEN") {
          runSessionCleanupHooks();
          setSession(null);
          setIsForbidden(true);
          return { ok: false, forbidden: true, error };
        }
        clearLocalSession({
          variant: "danger",
          title: "Authentication Failed",
          message: error.message || "Sign-in failed.",
        });
        return { ok: false, forbidden: false, error };
      } finally {
        setIsAuthenticating(false);
      }
    },
    [establishSession, clearLocalSession, runSessionCleanupHooks]
  );

  // Development-only mock sign-in; eliminated from production builds by Vite.
  const signInMock = useCallback(
    ({ forbidden = false, expiresInMs = 60 * 60 * 1000 } = {}) => {
      if (import.meta.env.PROD || !ENV.useMockApi) {
        throw new Error("Mock authentication is disabled outside development mode.");
      }
      if (forbidden) {
        runSessionCleanupHooks();
        setSession({
          accessToken: "mock-non-hr-token",
          expiresAt: Date.now() + expiresInMs,
          isMockSession: true,
          user: {
            sub: "mock-employee-001",
            username: "employee.demo@officefeast.local",
            groups: ["Employee"],
          },
        });
        setIsForbidden(true);
        return;
      }

      establishSession({
        accessToken: "mock-hr-access-token",
        expiresAt: Date.now() + expiresInMs,
        isMockSession: true,
        user: {
          sub: "mock-hr-001",
          username: "hr.organiser@officefeast.local",
          groups: ["HR"],
        },
      });
    },
    [establishSession, runSessionCleanupHooks]
  );

  const signOut = useCallback(() => {
    const wasMock = Boolean(session?.isMockSession);
    clearLocalSession({
      variant: "info",
      title: "Signed Out",
      message: "You have been signed out and local session data has been cleared.",
    });
    if (!wasMock && isCognitoConfigured()) {
      const logoutUrl = buildCognitoLogoutUrl();
      if (logoutUrl) {
        window.location.assign(logoutUrl);
      }
    }
  }, [session, clearLocalSession]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user || null,
        isAuthenticated: Boolean(session?.accessToken) && !isForbidden && !isSessionExpired(),
        isForbidden,
        isAuthenticating,
        authNotice,
        clearAuthNotice: () => setAuthNotice(null),
        registerSessionCleanup,
        signIn,
        signInMock: import.meta.env.DEV && ENV.useMockApi ? signInMock : undefined,
        handleAuthCallback,
        signOut,
        clearLocalSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
