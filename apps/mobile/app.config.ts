import type { ExpoConfig } from "expo/config";

/**
 * STAGING ONLY. The app ids end in ".staging" on purpose, so this build can never
 * replace a store app. Production ids get added after launch is approved.
 */
const api = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";
const { protocol, host } = new URL(api);
const https = protocol === "https:";
if (process.env.EAS_BUILD_PROFILE === "staging" && !https) {
  throw new Error("Set EXPO_PUBLIC_API_URL to the https:// staging address before building.");
}

const config: ExpoConfig = {
  name: "Rivbend Staging",
  slug: "rivbend",
  version: "0.1.0",
  scheme: "rivbend",
  orientation: "portrait",
  userInterfaceStyle: "light",
  icon: "./assets/icon.png",
  ios: {
    bundleIdentifier: "com.riverbendwebco.rivbend.staging",
    supportsTablet: true,
    usesAppleSignIn: true,
    associatedDomains: https ? [`applinks:${host}`, `webcredentials:${host}`] : [],
    config: { usesNonExemptEncryption: false },
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyCollectedDataTypes: ["Name", "EmailAddress", "PhoneNumber", "DeviceID", "OtherUserContent"].map((type) => ({
        NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${type}`,
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"],
      })),
    },
  },
  android: {
    package: "com.riverbendwebco.rivbend.staging",
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#02142a" },
    ...(process.env.GOOGLE_SERVICES_JSON && { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }),
    intentFilters: https
      ? [{ action: "VIEW", autoVerify: true, data: [{ scheme: "https", host, pathPrefix: "/book/" }], category: ["BROWSABLE", "DEFAULT"] }]
      : [],
  },
  plugins: [
    "expo-router",
    "expo-apple-authentication",
    "expo-font",
    "expo-web-browser",
    ["expo-secure-store", { configureAndroidBackup: true, faceIDPermission: false }],
    ["expo-notifications", { icon: "./assets/notification-icon.png", color: "#12395b" }],
  ],
  experiments: { typedRoutes: true },
  extra: { eas: { projectId: process.env.EAS_PROJECT_ID } },
};
export default config;
