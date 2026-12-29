// Throwaway values, so tests never depend on or touch real settings.
Object.assign(process.env, {
  APP_ENV: "test",
  APP_BASE_URL: "http://localhost:3000",
  SESSION_SECRET: "test-only-secret-that-is-long-enough-0123456789",
  JOBS_SECRET: "test-only-jobs-secret",
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  SQUARE_ENVIRONMENT: "sandbox",
  SQUARE_APPLICATION_ID: "sandbox-app",
  SQUARE_APPLICATION_SECRET: "sandbox-secret",
  SQUARE_ACCESS_TOKEN: "platform-token",
  SQUARE_LOCATION_ID: "platform-location",
  SQUARE_SUBSCRIPTION_PLAN_VARIATION_ID: "plan-1",
  SQUARE_WEBHOOK_SIGNATURE_KEY: "webhook-key",
  RESEND_API_KEY: "",
});
