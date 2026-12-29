export const USER_ROLES = ["super_admin", "owner", "staff", "customer"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "canceled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const APPOINTMENT_STATUSES = ["confirmed", "completed", "canceled", "no_show"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Bookable start times fall on this grid. */
export const SLOT_INTERVAL_MINS = 15;
