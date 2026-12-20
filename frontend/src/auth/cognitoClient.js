import { ENV, isCognitoConfigured } from "../config/env.js";

const PKCE_HANDSHAKE_KEY = "office_feast_pkce_handshake";
const HANDSHAKE_MAX_AGE_MS = 10 * 60 * 1000;

// Deduplicates callback exchanges across React StrictMode double-effects in dev
const inFlightCallbacks = new Map();

function base64UrlEncode(bytes) {
  let binary = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.byteLength; i += 1) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function generateRandomBase64Url(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function computeCodeChallenge(verifier) {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(digest);
}

/**
 * Ensures post-login return paths stay strictly within HR routes (prevents open redirects).
 */
export function sanitizeReturnPath(candidate) {
  if (typeof candidate !== "string") return "/hr/events";
  if (!candidate.startsWith("/hr") || candidate.startsWith("//")) {
    return "/hr/events";
  }
  return candidate;
}

/**
 * Decodes a JWT payload safely without trusting client-side signature verification
 * (API Gateway & Lambda verify JWT signatures on every request).
 */
export function decodeJwtPayload(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = atob(padded);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function extractHrSessionFromAccessToken(accessToken, nowMs = Date.now()) {
  return sessionFromCognito(accessToken, nowMs, false);
}

export function sessionFromCognito(accessToken, nowMs = Date.now(), allowDemo = true) {
  const claims = decodeJwtPayload(accessToken);
  if (!claims) {
    const err = new Error("Received an unreadable access token from Cognito.");
    err.code = "UNAUTHENTICATED";
    err.status = 401;
    throw err;
  }

  if (claims.token_use !== "access") {
    const err = new Error("Only Cognito access tokens are accepted for HR sessions.");
    err.code = "UNAUTHENTICATED";
    err.status = 401;
    throw err;
  }

  if (typeof claims.exp === "number" && claims.exp * 1000 <= nowMs) {
    const err = new Error("Your Cognito access token has already expired. Please sign in again.");
    err.code = "UNAUTHENTICATED";
    err.status = 401;
    throw err;
  }

  const groups = Array.isArray(claims["cognito:groups"]) ? claims["cognito:groups"] : [];
  if (!groups.includes("HR")) {
    if (!allowDemo) {
      throw Object.assign(new Error("Your account does not belong to the HR group."), {
        code: "FORBIDDEN", status: 403,
      });
    }
    if (!claims.sub || claims.client_id !== ENV.cognitoClientId || !Number.isFinite(claims.exp)) {
      throw new Error("Invalid demo session. Please sign in again.");
    }
    // A demo session deliberately has no token the HR API client can use.
    return { isDemo: true, expiresAt: claims.exp * 1000, user: { sub: claims.sub } };
  }

  const expiresAt = typeof claims.exp === "number" ? claims.exp * 1000 : nowMs + 3600 * 1000;
  return {
    accessToken,
    expiresAt,
    user: {
      sub: claims.sub || "",
      username: claims.username || claims["cognito:username"] || "HR Organiser",
      groups,
    },
  };
}

/**
 * Starts Cognito Managed Login using OAuth 2.0 Authorization Code flow with PKCE.
 * Stores transient state, code_verifier, and safe return path in sessionStorage
 * ONLY during the redirect handshake.
 */
export async function startCognitoLogin({ returnTo = "/hr/events", signup = false } = {}) {
  if (!isCognitoConfigured()) {
    throw new Error(
      "Amazon Cognito is not configured yet. Set VITE_COGNITO_DOMAIN, VITE_COGNITO_CLIENT_ID, and VITE_COGNITO_REDIRECT_URI."
    );
  }

  const state = generateRandomBase64Url(24);
  const codeVerifier = generateRandomBase64Url(48);
  const codeChallenge = await computeCodeChallenge(codeVerifier);

  sessionStorage.setItem(
    PKCE_HANDSHAKE_KEY,
    JSON.stringify({
      state,
      codeVerifier,
      returnTo: sanitizeReturnPath(returnTo),
      createdAt: Date.now(),
    })
  );

  const params = new URLSearchParams({
    response_type: "code",
    client_id: ENV.cognitoClientId,
    redirect_uri: ENV.cognitoRedirectUri,
    scope: "openid profile email",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  const path = signup ? "/signup" : "/oauth2/authorize";
  window.location.assign(`${ENV.cognitoDomain}${path}?${params.toString()}`);
}

async function performCallbackExchange(searchString) {
  const params = new URLSearchParams(searchString);
  const oauthError = params.get("error");
  if (oauthError) {
    sessionStorage.removeItem(PKCE_HANDSHAKE_KEY);
    const err = new Error(
      params.get("error_description") || "Sign-in was cancelled or denied by Cognito."
    );
    err.code = "UNAUTHENTICATED";
    err.status = 401;
    throw err;
  }

  const code = params.get("code");
  const returnedState = params.get("state");
  const rawHandshake = sessionStorage.getItem(PKCE_HANDSHAKE_KEY);
  sessionStorage.removeItem(PKCE_HANDSHAKE_KEY);

  if (!code || !returnedState || !rawHandshake) {
    const err = new Error("Invalid or expired sign-in state. Please sign in again.");
    err.code = "UNAUTHENTICATED";
    err.status = 401;
    throw err;
  }

  let handshake;
  try {
    handshake = JSON.parse(rawHandshake);
  } catch {
    handshake = null;
  }

  const isExpiredHandshake =
    !handshake ||
    typeof handshake.createdAt !== "number" ||
    Date.now() - handshake.createdAt > HANDSHAKE_MAX_AGE_MS;

  if (
    !handshake ||
    isExpiredHandshake ||
    handshake.state !== returnedState ||
    !handshake.codeVerifier
  ) {
    const err = new Error("Sign-in state verification failed or timed out. Please try again.");
    err.code = "UNAUTHENTICATED";
    err.status = 401;
    throw err;
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: ENV.cognitoClientId,
    code,
    redirect_uri: ENV.cognitoRedirectUri,
    code_verifier: handshake.codeVerifier,
  });

  let response;
  try {
    response = await fetch(`${ENV.cognitoDomain}/oauth2/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
  } catch {
    const err = new Error("Unable to reach Amazon Cognito to complete sign-in.");
    err.code = "SERVICE_UNAVAILABLE";
    err.status = 503;
    throw err;
  }

  const tokenPayload = await response.json().catch(() => ({}));
  if (!response.ok || !tokenPayload.access_token) {
    const err = new Error(tokenPayload.error_description || "Unable to complete Cognito sign-in.");
    err.code = "UNAUTHENTICATED";
    err.status = 401;
    throw err;
  }

  const session = sessionFromCognito(tokenPayload.access_token);
  return {
    session,
    returnTo: session.isDemo ? "/demo" : sanitizeReturnPath(handshake.returnTo),
  };
}

/**
 * Handles the Cognito OAuth callback safely (deduplicated across StrictMode remounts),
 * verifies state, exchanges the authorization code, clears transient handshake state,
 * and returns the in-memory session and safe return path.
 */
export function completeCognitoCallback(searchString) {
  const key = searchString || "";
  if (inFlightCallbacks.has(key)) {
    return inFlightCallbacks.get(key);
  }
  const promise = performCallbackExchange(key).finally(() => {
    setTimeout(() => inFlightCallbacks.delete(key), 2000);
  });
  inFlightCallbacks.set(key, promise);
  return promise;
}

export function clearPkceHandshake() {
  if (typeof sessionStorage !== "undefined") {
    sessionStorage.removeItem(PKCE_HANDSHAKE_KEY);
  }
}

export function buildCognitoLogoutUrl() {
  if (!isCognitoConfigured()) return null;
  const params = new URLSearchParams({
    client_id: ENV.cognitoClientId,
    logout_uri: ENV.cognitoLogoutUri,
  });
  return `${ENV.cognitoDomain}/logout?${params.toString()}`;
}
