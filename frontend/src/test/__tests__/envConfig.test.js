import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadEnv } from "vite";
import { describe, expect, it } from "vitest";
import {
  formatEnvError,
  isLocalhostUrl,
  isPlaceholderValue,
  resolveRuntimeEnv,
  validateViteEnvironment,
} from "../../config/envValidation.js";

describe("Frontend environment mode separation and build validation", () => {
  it("enables mock API only in development mode and unconditionally blocks it in integration and production", () => {
    const devDefaultEnv = resolveRuntimeEnv(
      {
        MODE: "development",
        DEV: true,
        PROD: false,
      },
      "http://localhost:5173"
    );
    expect(devDefaultEnv.isDevelopment).toBe(true);
    expect(devDefaultEnv.isIntegration).toBe(false);
    expect(devDefaultEnv.isProduction).toBe(false);
    expect(devDefaultEnv.useMockApi).toBe(true);
    expect(devDefaultEnv.cognitoRedirectUri).toBe("http://localhost:5173/auth/callback");
    expect(devDefaultEnv.cognitoLogoutUri).toBe("http://localhost:5173/login");

    const devLiveOverrideEnv = resolveRuntimeEnv(
      {
        MODE: "development",
        DEV: true,
        PROD: false,
        VITE_USE_MOCK_API: "false",
        VITE_API_BASE_URL: "https://api.officefeast-test.example/",
      },
      "http://localhost:5173"
    );
    expect(devLiveOverrideEnv.isDevelopment).toBe(true);
    expect(devLiveOverrideEnv.useMockApi).toBe(false);
    expect(devLiveOverrideEnv.apiBaseUrl).toBe("https://api.officefeast-test.example");

    // Even if DEV=true and VITE_USE_MOCK_API="true" leak into integration mode, runtime forces mocks off.
    const integrationEnv = resolveRuntimeEnv(
      {
        MODE: "integration",
        DEV: true,
        PROD: false,
        VITE_USE_MOCK_API: "true",
        VITE_API_BASE_URL: "http://localhost:8000/",
      },
      "http://localhost:5173"
    );
    expect(integrationEnv.isIntegration).toBe(true);
    expect(integrationEnv.isDevelopment).toBe(false);
    expect(integrationEnv.useMockApi).toBe(false);
    expect(integrationEnv.apiBaseUrl).toBe("http://localhost:8000");

    const prodEnv = resolveRuntimeEnv(
      {
        MODE: "production",
        DEV: false,
        PROD: true,
        VITE_USE_MOCK_API: "true",
        VITE_API_BASE_URL: "https://api.officefeast.example/",
        VITE_COGNITO_DOMAIN: "https://officefeast.auth.ap-south-1.amazoncognito.com/",
        VITE_COGNITO_CLIENT_ID: "client_real_123",
      },
      "https://main.example.amplifyapp.com"
    );
    expect(prodEnv.isProduction).toBe(true);
    expect(prodEnv.isIntegration).toBe(false);
    expect(prodEnv.useMockApi).toBe(false);
    expect(prodEnv.apiBaseUrl).toBe("https://api.officefeast.example");
    expect(prodEnv.cognitoDomain).toBe("https://officefeast.auth.ap-south-1.amazoncognito.com");
    expect(prodEnv.cognitoRedirectUri).toBe("https://main.example.amplifyapp.com/auth/callback");
  });

  it("identifies localhost, loopback, and template placeholder values accurately", () => {
    expect(isLocalhostUrl("http://localhost:8000")).toBe(true);
    expect(isLocalhostUrl("https://api.localhost/v1")).toBe(true);
    expect(isLocalhostUrl("http://127.0.0.1:8000")).toBe(true);
    expect(isLocalhostUrl("https://127.0.1.5")).toBe(true);
    expect(isLocalhostUrl("http://[::1]:5173/auth/callback")).toBe(true);
    expect(isLocalhostUrl("http://0.0.0.0:8000")).toBe(true);
    expect(isLocalhostUrl("https://abc123.execute-api.ap-south-1.amazonaws.com")).toBe(false);

    expect(isPlaceholderValue("https://your-api-id.execute-api.ap-south-1.amazonaws.com")).toBe(true);
    expect(isPlaceholderValue("https://your-cognito-domain.auth.ap-south-1.amazoncognito.com")).toBe(true);
    expect(isPlaceholderValue("your-cognito-app-client-id")).toBe(true);
    expect(isPlaceholderValue("your_app_client_id")).toBe(true);
    expect(isPlaceholderValue("<API_URL>")).toBe(true);
    expect(isPlaceholderValue("https://prod-api.officefeast-test.com")).toBe(false);
  });

  it("validates Vite .env file precedence so .env.local cannot leak mocks into integration or production", () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), "office-feast-env-"));
    const savedViteEnv = {};
    for (const key of Object.keys(process.env)) {
      if (key.startsWith("VITE_")) {
        savedViteEnv[key] = process.env[key];
        delete process.env[key];
      }
    }

    try {
      // Simulate developer leaving old mock settings in .env.local
      writeFileSync(
        path.join(tempDir, ".env.local"),
        "VITE_USE_MOCK_API=true\nVITE_API_BASE_URL=http://localhost:8000\n"
      );
      writeFileSync(
        path.join(tempDir, ".env.development"),
        "VITE_USE_MOCK_API=true\nVITE_API_BASE_URL=\n"
      );
      writeFileSync(
        path.join(tempDir, ".env.integration"),
        "VITE_USE_MOCK_API=false\nVITE_API_BASE_URL=\nVITE_COGNITO_REDIRECT_URI=http://localhost:5173/auth/callback\n"
      );
      writeFileSync(
        path.join(tempDir, ".env.integration.local"),
        "VITE_API_BASE_URL=http://localhost:9000\n"
      );
      writeFileSync(
        path.join(tempDir, ".env.production"),
        "VITE_USE_MOCK_API=false\nVITE_API_BASE_URL=\nVITE_COGNITO_DOMAIN=\nVITE_COGNITO_CLIENT_ID=\n"
      );

      const devLoaded = loadEnv("development", tempDir, "VITE_");
      expect(devLoaded.VITE_USE_MOCK_API).toBe("true");

      const integrationLoaded = loadEnv("integration", tempDir, "VITE_");
      expect(integrationLoaded.VITE_USE_MOCK_API).toBe("false");
      expect(integrationLoaded.VITE_API_BASE_URL).toBe("http://localhost:9000");

      const prodLoaded = loadEnv("production", tempDir, "VITE_");
      expect(prodLoaded.VITE_USE_MOCK_API).toBe("false");
      expect(prodLoaded.VITE_API_BASE_URL).toBe("");
    } finally {
      for (const key of Object.keys(process.env)) {
        if (key.startsWith("VITE_")) {
          delete process.env[key];
        }
      }
      Object.assign(process.env, savedViteEnv);
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("rejects mock activation in integration mode while allowing local Python backend URLs", () => {
    const validIntegration = validateViteEnvironment(
      {
        VITE_USE_MOCK_API: "false",
        VITE_API_BASE_URL: "http://localhost:8000",
        VITE_COGNITO_DOMAIN: "https://officefeast-dev.auth.ap-south-1.amazoncognito.com",
        VITE_COGNITO_CLIENT_ID: "integrationclient123",
        VITE_COGNITO_REDIRECT_URI: "http://localhost:5173/auth/callback",
      },
      { command: "serve", mode: "integration" }
    );
    expect(validIntegration.valid).toBe(true);
    expect(validIntegration.errors).toEqual([]);
    expect(validIntegration.warnings).toEqual([]);

    const mockLeakIntegration = validateViteEnvironment(
      {
        VITE_USE_MOCK_API: "true",
        VITE_API_BASE_URL: "http://localhost:8000",
      },
      { command: "serve", mode: "integration" }
    );
    expect(mockLeakIntegration.valid).toBe(false);
    expect(mockLeakIntegration.errors.join("\n")).toMatch(/VITE_USE_MOCK_API cannot be enabled/i);
  });

  it("fails production builds on missing, placeholder, non-HTTPS, or localhost values and passes valid AWS URLs", () => {
    const missingProd = validateViteEnvironment({}, { command: "build", mode: "production" });
    expect(missingProd.valid).toBe(false);
    expect(missingProd.errors.length).toBe(3);
    expect(formatEnvError("production", missingProd.errors)).toMatch(/VITE_API_BASE_URL/);

    const localhostProd = validateViteEnvironment(
      {
        VITE_USE_MOCK_API: "false",
        VITE_API_BASE_URL: "http://localhost:8000",
        VITE_COGNITO_DOMAIN: "http://127.0.0.1:9000",
        VITE_COGNITO_CLIENT_ID: "your-cognito-app-client-id",
        VITE_COGNITO_REDIRECT_URI: "http://localhost:5173/auth/callback",
      },
      { command: "build", mode: "production" }
    );
    expect(localhostProd.valid).toBe(false);
    const combined = localhostProd.errors.join("\n");
    expect(combined).toMatch(/VITE_API_BASE_URL.*localhost/i);
    expect(combined).toMatch(/VITE_COGNITO_DOMAIN.*https:\/\//i);
    expect(combined).toMatch(/VITE_COGNITO_DOMAIN.*localhost/i);
    expect(combined).toMatch(/VITE_COGNITO_CLIENT_ID.*placeholder/i);
    expect(combined).toMatch(/VITE_COGNITO_REDIRECT_URI.*localhost/i);

    const domainWithPath = validateViteEnvironment(
      {
        VITE_API_BASE_URL: "https://abc123.execute-api.ap-south-1.amazonaws.com/prod",
        VITE_COGNITO_DOMAIN: "https://officefeast.auth.ap-south-1.amazoncognito.com/login",
        VITE_COGNITO_CLIENT_ID: "realclientid123",
      },
      { command: "build", mode: "production" }
    );
    expect(domainWithPath.valid).toBe(false);
    expect(domainWithPath.errors.join("\n")).toMatch(/origin only/i);

    const validProd = validateViteEnvironment(
      {
        VITE_USE_MOCK_API: "false",
        VITE_API_BASE_URL: "https://abc123.execute-api.ap-south-1.amazonaws.com/prod",
        VITE_COGNITO_DOMAIN: "https://officefeast.auth.ap-south-1.amazoncognito.com",
        VITE_COGNITO_CLIENT_ID: "4d7n9exampleclientid123",
      },
      { command: "build", mode: "production" }
    );
    expect(validProd.valid).toBe(true);
    expect(validProd.errors).toEqual([]);
  });

  it("blocks forbidden client secret env variables across all modes", () => {
    for (const mode of ["development", "integration", "production"]) {
      const result = validateViteEnvironment(
        {
          VITE_GEMINI_API_KEY: "should-never-exist",
          VITE_COGNITO_CLIENT_SECRET: "secret-should-never-exist",
          VITE_AWS_SECRET_ACCESS_KEY: "aws-secret-never",
        },
        { command: mode === "production" ? "build" : "serve", mode }
      );
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(3);
    }
  });
});
