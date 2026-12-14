import path from "node:path";
import { defineConfig } from "vitest/config";

// Locally the connection comes from .env; in CI DATABASE_URL is already set.
try {
  process.loadEnvFile(".env");
} catch {}

// Tests run against their own database so they never touch dev data.
const resolveTestDatabaseUrl = () => {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  if (!process.env.DATABASE_URL)
    throw new Error("Define TEST_DATABASE_URL or DATABASE_URL to run tests");

  const url = new URL(process.env.DATABASE_URL);
  if (!url.pathname.endsWith("_test")) url.pathname += "_test";
  return url.toString();
};

// Set in the main process so globalSetup (migrations) and workers share it.
process.env.DATABASE_URL = resolveTestDatabaseUrl();

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    environment: "node",
    globalSetup: ["./tests/global-setup.ts"],
    setupFiles: ["./tests/setup.ts"],
    // All files share one database, so they must not run concurrently.
    fileParallelism: false,
    env: {
      PAYPAL_OAUTH_URL: "https://paypal.test/v1/oauth2/token",
      PAYPAL_ORDERS_URL: "https://paypal.test/v2/checkout/orders",
      NEXT_PUBLIC_PAYPAL_CLIENT_ID: "test-client-id",
      PAYPAL_SECRET: "test-secret",
    },
  },
});
