import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { formatEnvError, validateViteEnvironment } from "./src/config/envValidation.js";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const validation = validateViteEnvironment(env, { command, mode });

  if (mode !== "test") {
    for (const warning of validation.warnings) {
      console.warn(`[Office Feast Config Warning] ${warning}`);
    }
  }

  if (!validation.valid) {
    throw new Error(formatEnvError(mode, validation.errors));
  }

  return {
    plugins: [react(), tailwindcss()],
    test: {
      environment: "jsdom",
      setupFiles: "./src/test/setup.js",
      globals: true,
      css: true,
    },
  };
});
