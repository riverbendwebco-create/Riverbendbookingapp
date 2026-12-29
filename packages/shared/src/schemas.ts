import { z } from "zod";
import { BUSINESS_CATEGORIES } from "./constants";
import { toE164 } from "./format";

export const slugSchema = z
  .string()
  .min(3)
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single dashes");

export const hhmmSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM, 24-hour");

export const timezoneSchema = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, "Unknown time zone");

const cents = z.number().int().min(0).max(10_000_000);

export const serviceInputSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000).nullish(),
    priceCents: cents,
    depositCents: cents.nullish(),
    durationMins: z.number().int().min(5).max(1440),
    bufferAfterMins: z.number().int().min(0).max(480).default(0),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().default(0),
  })
  .refine((s) => s.depositCents == null || s.depositCents <= s.priceCents, {
    path: ["depositCents"],
    message: "Deposit cannot be more than the price",
  });
export type ServiceInput = z.infer<typeof serviceInputSchema>;

export const scheduleInputSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: hhmmSchema,
    endTime: hhmmSchema,
    isWorking: z.boolean(),
  })
  .refine((s) => s.startTime < s.endTime, {
    path: ["endTime"],
    message: "End time must be after start time",
  });
export type ScheduleInput = z.infer<typeof scheduleInputSchema>;

const hasOverlap = (shifts: ScheduleInput[]) => {
  const sorted = shifts.filter((s) => s.isWorking).sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  return sorted.some((s, i) => i > 0 && sorted[i - 1]!.dayOfWeek === s.dayOfWeek && sorted[i - 1]!.endTime > s.startTime);
};
export const weekScheduleSchema = z
  .array(scheduleInputSchema)
  .max(35)
  .refine((shifts) => !hasOverlap(shifts), "Shifts on the same day overlap");

const optionalText = (max: number) =>
  z.string().trim().max(max).nullish().transform((v) => v || null);
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address"));
export const phoneSchema = z
  .string()
  .trim()
  .max(30)
  .refine((v) => v.replace(/\D/g, "").length >= 7, "Enter a valid phone number");
const httpsUrl = z.url({ protocol: /^https$/, error: "Use a link that starts with https://" }).max(500);

export const passwordSchema = z.string().min(10, "Use at least 10 characters").max(200);
export const signupSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120),
  email: emailSchema,
  password: passwordSchema,
});
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(200) });

const loginPhone = z.string().max(40).transform((v, ctx) => {
  const phone = toE164(v);
  if (!phone) ctx.addIssue({ code: "custom", message: "That doesn't look like a full phone number." });
  return phone ?? "";
});
export const phoneCodeRequestSchema = z.object({ phone: loginPhone });
export const phoneCodeSchema = z.object({ phone: loginPhone, code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code") });

export const businessInputSchema = z.object({
  businessName: z.string().trim().min(1, "Enter your business name").max(120),
  slug: slugSchema,
  category: z.enum(BUSINESS_CATEGORIES),
  logoUrl: httpsUrl.nullish().or(z.literal("").transform(() => null)),
  primaryColor: z.string().regex(/^#[0-9a-f]{6}$/i, "Use a color like #1F4E5F"),
  phone: phoneSchema.nullish().or(z.literal("").transform(() => null)),
  email: emailSchema.nullish().or(z.literal("").transform(() => null)),
  address: optionalText(200),
  city: optionalText(100),
  state: optionalText(50),
  zip: optionalText(20),
  timezone: timezoneSchema,
  bookingLeadTimeMins: z.number().int().min(0).max(43_200),
  cancellationWindowHours: z.number().int().min(0).max(720),
  requireDeposit: z.boolean(),
});
export type BusinessInput = z.infer<typeof businessInputSchema>;
export const businessPatchSchema = businessInputSchema.partial();

export const staffInputSchema = z.object({
  displayName: z.string().trim().min(1, "Enter a name").max(120),
  title: optionalText(120),
  bio: optionalText(1000),
  avatarUrl: httpsUrl.nullish().or(z.literal("").transform(() => null)),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});
export type StaffInput = z.infer<typeof staffInputSchema>;

export const staffOffersSchema = z
  .array(
    z.object({
      serviceId: z.uuid(),
      customPriceCents: cents.nullish(),
      customDurationMins: z.number().int().min(5).max(1440).nullish(),
    }),
  )
  .max(200)
  .refine((o) => new Set(o.map((x) => x.serviceId)).size === o.length, "A service is listed twice");

export const timeOffSchema = z
  .object({
    staffId: z.uuid().nullable(),
    start: z.iso.datetime({ offset: true }).pipe(z.coerce.date()),
    end: z.iso.datetime({ offset: true }).pipe(z.coerce.date()),
    reason: optionalText(200),
  })
  .refine((t) => t.start < t.end, { path: ["end"], message: "End must be after start" });

export const onboardingSchema = z.object({
  business: businessInputSchema,
  hours: weekScheduleSchema.refine((h) => h.some((s) => s.isWorking), "Choose at least one open day"),
  services: z.array(serviceInputSchema).min(1, "Add at least one service").max(50),
  staff: z.array(staffInputSchema).min(1, "Add at least one person").max(50),
});
export type OnboardingInput = z.input<typeof onboardingSchema>;

export const PAYMENT_CHOICES = ["none", "deposit", "full"] as const;
export type PaymentChoice = (typeof PAYMENT_CHOICES)[number];

export const bookingInputSchema = z.object({
  /** Made by the client, so sending the same request twice books once. */
  bookingId: z.uuid(),
  serviceId: z.uuid(),
  /** Null means "First available". */
  staffId: z.uuid().nullable(),
  start: z.iso.datetime({ offset: true }).pipe(z.coerce.date()),
  customerName: z.string().trim().min(1, "Enter your name").max(120),
  /** Optional: customers are known by phone number. */
  customerEmail: emailSchema.nullish().or(z.literal("").transform(() => null)).transform((v) => v ?? null),
  customerPhone: phoneSchema,
  notes: optionalText(1000),
  payment: z.enum(PAYMENT_CHOICES).default("none"),
});
export type BookingInput = z.infer<typeof bookingInputSchema>;

/** A booking the owner adds by hand, such as a phone call or a walk-in. */
export const ownerBookingSchema = bookingInputSchema.omit({ payment: true }).extend({
  staffId: z.uuid(),
  customerPhone: phoneSchema.nullish().or(z.literal("").transform(() => null)),
});
