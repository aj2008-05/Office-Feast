/**
 * Environment resolution and validation rules for Office Feast frontend.
 *
 * Kept free of Node-only modules and `import.meta.env` so both Vite CLI config
 * (`vite.config.js`) and browser runtime config (`src/config/env.js`) enforce
 * the same rules and can be unit tested directly.
 */

export const SUPPORTED_MODES = new Set(["development", "integration", "production", "test"]);

const FORBIDDEN_CLIENT_SECRET_PATTERNS = [
  /^VITE_GEMINI/i,
  /^VITE_GOOGLE_API_KEY$/i,
  /^VITE_COGNITO_CLIENT_SECRET$/i,
  /^VITE_AWS_SECRET/i,
  /^VITE_AWS_ACCESS_KEY/i,
  /^VITE_AWS_SESSION_TOKEN$/i,
  /^VITE_.*(_SECRET|_PRIVATE_KEY|SECRET_KEY)$/i,
];

export function normalizeBaseUrl(value) {
  return String(value || "")
    .trim()
    .replace(/\/+$/, "");
}

export function isPlaceholderValue(value) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();
  if (!normalized) return false;

  if (/^<[^>]+>$/.test(normalized)) return true;
  if (normalized.includes("replace_with") || normalized.includes("replace-with")) return true;
  if (/x{6,}/i.test(normalized)) return true;

  return (
    normalized.includes("your-api-id") ||
    normalized.includes("your-cognito-domain") ||
    normalized.includes("your-domain.auth.") ||
    normalized.includes("your-cognito-app-client-id") ||
    normalized === "your_app_client_id" ||
    normalized.includes("your-app-id.amplifyapp.com")
  );
}

export function isLocalhostUrl(urlString) {
  try {
    const parsed = new URL(String(urlString || "").trim());
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "localhost.localdomain" ||
      host === "0.0.0.0" ||
      host === "::" ||
      host === "::1" ||
      host === "0:0:0:0:0:0:0:1" ||
      host === "::ffff:7f00:1" ||
      /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
    );
  } catch {
    return false;
  }
}

export function findForbiddenClientSecretKeys(rawEnv = {}) {
  return Object.entries(rawEnv)
    .filter(([key, value]) => {
      if (!key.startsWith("VITE_")) return false;
      if (String(value || "").trim() === "") return false;
      return FORBIDDEN_CLIENT_SECRET_PATTERNS.some((pattern) => pattern.test(key));
    })
    .map(([key]) => key);
}

function validateUrlVar(
  name,
  rawValue,
  { required = false, allowHttp = false, allowLocalhost = false, requireNoPath = false }
) {
  const errors = [];
  const value = String(rawValue || "").trim();

  if (!value) {
    if (required) {
      errors.push(`${name} is missing. Provide a deployed HTTPS URL before running a production build.`);
    }
    return errors;
  }

  if (isPlaceholderValue(value)) {
    errors.push(
      `${name} ("${value}") is still a template placeholder. Replace it with your actual deployed URL.`
    );
    return errors;
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    errors.push(`${name} ("${value}") is not a valid URL.`);
    return errors;
  }

  const allowedProtocols = allowHttp ? ["http:", "https:"] : ["https:"];
  if (!allowedProtocols.includes(parsed.protocol)) {
    errors.push(
      `${name} ("${value}") must use ${allowHttp ? "http:// or https://" : "https://"}.`
    );
  }

  if (!allowLocalhost && isLocalhostUrl(value)) {
    errors.push(
      `${name} ("${value}") points to localhost or a loopback address, which is not permitted in production builds.`
    );
  }

  if (requireNoPath && ((parsed.pathname && parsed.pathname !== "/") || parsed.search || parsed.hash)) {
    errors.push(
      `${name} ("${value}") must be the Cognito Hosted UI origin only without a path or query string.`
    );
  }

  return errors;
}

/**
 * Validates environment configuration for Vite `serve` and `build` commands.
 */
export function validateViteEnvironment(
  rawEnv = {},
  { command = "serve", mode = "development" } = {}
) {
  const errors = [];
  const warnings = [];
  const normalizedMode = String(mode || "development").trim();

  const forbiddenSecretKeys = findForbiddenClientSecretKeys(rawEnv);
  for (const key of forbiddenSecretKeys) {
    errors.push(
      `${key} is defined in frontend environment configuration. Never expose Gemini API keys, AWS credentials, or Cognito client secrets in React VITE_* variables.`
    );
  }

  const useMockFlag = String(rawEnv.VITE_USE_MOCK_API || "")
    .trim()
    .toLowerCase();

  if (normalizedMode === "integration") {
    if (useMockFlag === "true") {
      errors.push(
        "VITE_USE_MOCK_API cannot be enabled (true) in integration mode. Remove VITE_USE_MOCK_API=true from shell env, .env.local, or .env.integration.local; use `npm run dev` for mock development."
      );
    }

    errors.push(
      ...validateUrlVar("VITE_API_BASE_URL", rawEnv.VITE_API_BASE_URL, {
        required: false,
        allowHttp: true,
        allowLocalhost: true,
      }),
      ...validateUrlVar("VITE_COGNITO_DOMAIN", rawEnv.VITE_COGNITO_DOMAIN, {
        required: false,
        allowHttp: true,
        allowLocalhost: true,
        requireNoPath: true,
      }),
      ...validateUrlVar("VITE_COGNITO_REDIRECT_URI", rawEnv.VITE_COGNITO_REDIRECT_URI, {
        required: false,
        allowHttp: true,
        allowLocalhost: true,
      }),
      ...validateUrlVar("VITE_COGNITO_LOGOUT_URI", rawEnv.VITE_COGNITO_LOGOUT_URI, {
        required: false,
        allowHttp: true,
        allowLocalhost: true,
      })
    );

    if (!String(rawEnv.VITE_API_BASE_URL || "").trim()) {
      warnings.push(
        "VITE_API_BASE_URL is not set for integration mode. Configure it in frontend/.env.integration.local or shell environment to send real API requests."
      );
    }
    if (
      !String(rawEnv.VITE_COGNITO_DOMAIN || "").trim() ||
      !String(rawEnv.VITE_COGNITO_CLIENT_ID || "").trim()
    ) {
      warnings.push(
        "VITE_COGNITO_DOMAIN or VITE_COGNITO_CLIENT_ID is not set for integration mode. Protected HR Cognito login will stay disabled until configured."
      );
    }
  }

  if (normalizedMode === "production") {
    if (useMockFlag === "true") {
      errors.push("VITE_USE_MOCK_API cannot be enabled (true) in production mode.");
    }

    if (command === "build") {
      errors.push(
        ...validateUrlVar("VITE_API_BASE_URL", rawEnv.VITE_API_BASE_URL, {
          required: true,
          allowHttp: false,
          allowLocalhost: false,
        }),
        ...validateUrlVar("VITE_COGNITO_DOMAIN", rawEnv.VITE_COGNITO_DOMAIN, {
          required: true,
          allowHttp: false,
          allowLocalhost: false,
          requireNoPath: true,
        }),
        ...validateUrlVar("VITE_COGNITO_REDIRECT_URI", rawEnv.VITE_COGNITO_REDIRECT_URI, {
          required: false,
          allowHttp: false,
          allowLocalhost: false,
        }),
        ...validateUrlVar("VITE_COGNITO_LOGOUT_URI", rawEnv.VITE_COGNITO_LOGOUT_URI, {
          required: false,
          allowHttp: false,
          allowLocalhost: false,
        })
      );

      const clientId = String(rawEnv.VITE_COGNITO_CLIENT_ID || "").trim();
      if (!clientId) {
        errors.push(
          "VITE_COGNITO_CLIENT_ID is missing. Provide the Cognito App Client ID before running a production build."
        );
      } else if (isPlaceholderValue(clientId)) {
        errors.push(
          `VITE_COGNITO_CLIENT_ID ("${clientId}") is still a template placeholder. Replace it with your Cognito App Client ID.`
        );
      } else if (/\s/.test(clientId)) {
        errors.push("VITE_COGNITO_CLIENT_ID must not contain whitespace.");
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function formatEnvError(mode, errors) {
  const details = errors.map((item) => ` - ${item}`).join("\n");
  return (
    `[Office Feast Configuration Error] Invalid "${mode}" environment configuration:\n` +
    `${details}\n` +
    `Check frontend/.env.example and avoid placing mode-specific overrides in .env.local.`
  );
}

/**
 * Resolves the browser runtime configuration object (`ENV`) with strict mode isolation.
 */
export function resolveRuntimeEnv(rawEnv = {}, origin = "") {
  const mode = String(rawEnv.MODE || (rawEnv.PROD ? "production" : "development")).trim();
  const isProduction = mode === "production";
  const isIntegration = mode === "integration";
  const isTest = mode === "test";
  const isDevelopment = mode === "development";

  // In `development` mode, mock API defaults ON when `VITE_USE_MOCK_API` is unset so a fresh
  // checkout runs safely with synthetic data, while `.env.local` setting `VITE_USE_MOCK_API=false`
  // switches `npm run dev` cleanly to live AWS integration.
  // In `integration` and `production` modes, mock API execution is strictly forbidden.
  const rawMockFlag = String(rawEnv.VITE_USE_MOCK_API || "")
    .trim()
    .toLowerCase();
  const mockFlagActive = isDevelopment
    ? rawMockFlag !== "false"
    : isTest
      ? rawMockFlag === "true"
      : false;
  const allowMockMode = (isDevelopment || isTest) && !rawEnv.PROD;
  const useMockApi = allowMockMode && Boolean(rawEnv.DEV) && mockFlagActive;

  const apiBaseUrl = normalizeBaseUrl(rawEnv.VITE_API_BASE_URL);
  const cognitoDomain = normalizeBaseUrl(rawEnv.VITE_COGNITO_DOMAIN);
  const cognitoClientId = String(rawEnv.VITE_COGNITO_CLIENT_ID || "").trim();
  const redirectOverride = String(rawEnv.VITE_COGNITO_REDIRECT_URI || "").trim();
  const logoutOverride = String(rawEnv.VITE_COGNITO_LOGOUT_URI || "").trim();

  return {
    mode,
    isProduction,
    isIntegration,
    isDevelopment,
    useMockApi,
    apiBaseUrl,
    cognitoDomain,
    cognitoClientId,
    cognitoRedirectUri: redirectOverride || (origin ? `${origin}/auth/callback` : ""),
    cognitoLogoutUri: logoutOverride || (origin ? `${origin}/login` : ""),
  };
}
