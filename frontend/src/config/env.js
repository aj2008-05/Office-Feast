import { isPlaceholderValue, resolveRuntimeEnv } from "./envValidation.js";

/**
 * Centralised frontend environment configuration.
 * - `development` mode: enables mock API by default unless `VITE_USE_MOCK_API=false`.
 * - `integration` mode: strictly disables mocks and talks to real backend URLs.
 * - `production` mode: strictly disables mocks and validates required AWS URLs at build time.
 */
export const ENV = resolveRuntimeEnv(
  import.meta.env,
  typeof window !== "undefined" ? window.location.origin : ""
);

export function isCognitoConfigured() {
  return Boolean(
    ENV.cognitoDomain &&
      !isPlaceholderValue(ENV.cognitoDomain) &&
      ENV.cognitoClientId &&
      !isPlaceholderValue(ENV.cognitoClientId) &&
      ENV.cognitoRedirectUri
  );
}
