const isProductionBuild = Boolean(import.meta.env.PROD);

/**
 * Centralised frontend environment configuration.
 * Mock mode and mock authentication are hard-disabled in production builds.
 */
export const ENV = {
  isProduction: isProductionBuild,
  isDevelopment: Boolean(import.meta.env.DEV),
  useMockApi: !isProductionBuild && import.meta.env.VITE_USE_MOCK_API === "true",
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, ""),
  cognitoDomain: (import.meta.env.VITE_COGNITO_DOMAIN || "").replace(/\/+$/, ""),
  cognitoClientId: import.meta.env.VITE_COGNITO_CLIENT_ID || "",
  cognitoRedirectUri:
    import.meta.env.VITE_COGNITO_REDIRECT_URI ||
    (typeof window !== "undefined" ? `${window.location.origin}/auth/callback` : ""),
  cognitoLogoutUri:
    import.meta.env.VITE_COGNITO_LOGOUT_URI ||
    (typeof window !== "undefined" ? `${window.location.origin}/login` : ""),
};

export function isCognitoConfigured() {
  return Boolean(ENV.cognitoDomain && ENV.cognitoClientId && ENV.cognitoRedirectUri);
}
