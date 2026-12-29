export const USER_ROLES = ["super_admin", "owner", "staff", "customer"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "canceled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** pending_payment holds a slot for a few minutes while the customer pays online. */
export const APPOINTMENT_STATUSES = ["confirmed", "completed", "canceled", "no_show", "pending_payment"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Bookable start times fall on this grid. */
export const SLOT_INTERVAL_MINS = 15;

/** How far ahead customers can book. */
export const BOOKING_HORIZON_DAYS = 180;

/** How long an unpaid online booking keeps its slot. */
export const PAYMENT_HOLD_MINS = 15;

export const BUSINESS_CATEGORIES = ["barbershop", "salon", "spa", "auto_detailing", "studio", "contractor", "other"] as const;
export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];
export const CATEGORY_LABELS: Record<BusinessCategory, string> = {
  barbershop: "Barbershop",
  salon: "Salon",
  spa: "Spa",
  auto_detailing: "Auto detailing",
  studio: "Studio",
  contractor: "Contractor",
  other: "Other",
};

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
