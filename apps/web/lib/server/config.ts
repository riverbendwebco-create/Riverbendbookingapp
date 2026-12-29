export class NotConfiguredError extends Error {}

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new NotConfiguredError(`${name} is not set.`);
  return value;
}

/** Read when used, so pages that do not need a setting work without it. */
export const config = {
  get baseUrl() {
    // Render sets RENDER_EXTERNAL_URL itself. Set APP_BASE_URL once there is a custom domain.
    const url = (process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/+$/, "");
    // Secure cookies and private links depend on this, so a server without HTTPS must not run.
    if (process.env.APP_ENV === "staging" && !url.startsWith("https://")) throw new NotConfiguredError("APP_BASE_URL must start with https:// on staging.");
    return url;
  },
  get sessionSecret() {
    const secret = need("SESSION_SECRET");
    if (secret.length < 32) throw new NotConfiguredError("SESSION_SECRET must be at least 32 characters.");
    return secret;
  },
  get jobsSecret() {
    return need("JOBS_SECRET");
  },
  get trialDays() {
    const days = Number(process.env.RIVBEND_TRIAL_DAYS || 14);
    if (!Number.isInteger(days) || days < 0) throw new NotConfiguredError("RIVBEND_TRIAL_DAYS must be a whole number.");
    return days;
  },
  get tokenEncryptionKey() {
    const key = Buffer.from(need("TOKEN_ENCRYPTION_KEY"), "base64");
    if (key.length !== 32) throw new NotConfiguredError("TOKEN_ENCRYPTION_KEY must be 32 bytes, base64 encoded.");
    return key;
  },
  /** Never true for a live server, or when APP_ENV is missing. */
  get isTestServer() {
    return ["development", "staging", "test"].includes(process.env.APP_ENV ?? "");
  },
  texting: {
    get on() {
      return process.env.SMS_ENABLED === "true";
    },
    get accountSid() {
      return need("TWILIO_ACCOUNT_SID");
    },
    get authToken() {
      return need("TWILIO_AUTH_TOKEN");
    },
    get from() {
      return need("TWILIO_FROM_NUMBER");
    },
  },
  square: {
    get applicationId() {
      return need("SQUARE_APPLICATION_ID");
    },
    get applicationSecret() {
      return need("SQUARE_APPLICATION_SECRET");
    },
    get accessToken() {
      return need("SQUARE_ACCESS_TOKEN");
    },
    get locationId() {
      return need("SQUARE_LOCATION_ID");
    },
    get planVariationId() {
      return need("SQUARE_SUBSCRIPTION_PLAN_VARIATION_ID");
    },
    get webhookSignatureKey() {
      return need("SQUARE_WEBHOOK_SIGNATURE_KEY");
    },
    get configured() {
      return Boolean(process.env.SQUARE_APPLICATION_ID && process.env.SQUARE_APPLICATION_SECRET && process.env.TOKEN_ENCRYPTION_KEY);
    },
  },
};
