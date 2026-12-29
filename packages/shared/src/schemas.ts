import { z } from "zod";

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
