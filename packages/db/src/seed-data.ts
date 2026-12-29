import { addDays, dayOfWeek, localToUtc, utcToLocal, type AppointmentStatus } from "@rivbend/shared";
import { eq } from "drizzle-orm";
import { withSystem, type Database, type Tx } from "./client";
import { hashPassword } from "./password";
import {
  appointments,
  availabilityOverrides,
  services,
  staffMembers,
  staffSchedules,
  staffServices,
  tenants,
  users,
} from "./schema";

export const SEED_SLUG = "main-street-barber";
const TZ = "America/Chicago";

type StaffKey = "marcus" | "elena" | "tyler";
type ServiceKey = "cut" | "fade" | "beard" | "combo" | "shave" | "kids";

// Fictional people. example.com and 555-01xx numbers cannot reach anyone.
const PEOPLE = {
  owner: { email: "marcus@mainstreetbarber.example.com", fullName: "Marcus Bell", role: "owner" },
  elena: { email: "elena@mainstreetbarber.example.com", fullName: "Elena Ruiz", role: "staff" },
  tyler: { email: "tyler@mainstreetbarber.example.com", fullName: "Tyler Novak", role: "staff" },
  customer: { email: "jordan.customer@example.com", fullName: "Jordan Hayes", role: "customer" },
  admin: { email: "admin@rivbend.example.com", fullName: "Rivbend Admin", role: "super_admin" },
} as const;

const STAFF: Record<StaffKey, { displayName: string; title: string; bio: string }> = {
  marcus: { displayName: "Marcus Bell", title: "Owner & Master Barber", bio: "Classic cuts and straight-razor shaves for 18 years." },
  elena: { displayName: "Elena Ruiz", title: "Senior Barber", bio: "Fades, tapers and beard design." },
  tyler: { displayName: "Tyler Novak", title: "Barber", bio: "Quick, clean cuts. Great with kids." },
};

const SERVICES: Record<ServiceKey, typeof services.$inferInsert extends infer S ? Omit<S, "tenantId" | "id"> : never> = {
  cut: { name: "Classic Haircut", description: "Consultation, cut and neck shave.", priceCents: 3000, durationMins: 30, bufferAfterMins: 5 },
  fade: { name: "Skin Fade", description: "Zero or foil fade, blended and lined up.", priceCents: 3800, durationMins: 45, bufferAfterMins: 5 },
  beard: { name: "Beard Trim & Line-Up", description: "Shape, trim and hot towel.", priceCents: 2000, durationMins: 20, bufferAfterMins: 5 },
  combo: { name: "Haircut & Beard Combo", description: "Classic haircut plus a full beard trim.", priceCents: 4500, depositCents: 1000, durationMins: 60, bufferAfterMins: 10 },
  shave: { name: "Hot Towel Shave", description: "Straight-razor shave with hot towels.", priceCents: 4000, depositCents: 1000, durationMins: 45, bufferAfterMins: 10 },
  kids: { name: "Kids Cut (12 & under)", description: "A patient cut for younger clients.", priceCents: 2200, durationMins: 30, bufferAfterMins: 5 },
};

/** Who does what. A price or duration here replaces the service's own. */
const OFFERS: Record<StaffKey, Partial<Record<ServiceKey, { price?: number; mins?: number }>>> = {
  marcus: { cut: { price: 3500 }, fade: { price: 4500 }, beard: {}, combo: { price: 5200 }, shave: {} },
  elena: { cut: {}, fade: { mins: 40 }, beard: {}, combo: {}, kids: {} },
  tyler: { cut: { price: 2600 }, fade: { price: 3400, mins: 55 }, beard: {}, kids: {} },
};

/** Day of week (0 = Sunday) to shifts. Days left out are saved as not working. */
const SHIFTS: Record<StaffKey, Record<number, [string, string][]>> = {
  marcus: Object.fromEntries([2, 3, 4, 5].map((d) => [d, [["09:00", "17:00"]]]).concat([[6, [["08:00", "14:00"]]]])),
  elena: Object.fromEntries([1, 2, 4, 5].map((d) => [d, [["10:00", "14:00"], ["15:00", "19:00"]]]).concat([[6, [["08:00", "14:00"]]]])),
  tyler: Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, [["11:00", "19:00"]]])),
};

/** Nth working day for that barber: -1 is their last one, 1 their next. Never today. */
const BOOKINGS: [StaffKey, number, string, ServiceKey, string, AppointmentStatus, string?][] = [
  ["marcus", -4, "09:30", "shave", "Walt Jensen", "completed"],
  ["marcus", -2, "10:00", "combo", "Jordan Hayes", "completed"],
  ["marcus", -1, "11:00", "cut", "Priya Shah", "no_show"],
  ["elena", -3, "10:30", "fade", "Devon Clark", "completed"],
  ["elena", -1, "12:00", "kids", "Sam Whitaker", "completed", "Booked for son, age 7"],
  ["tyler", -2, "13:00", "cut", "Chris Lund", "completed"],
  ["tyler", -1, "15:00", "beard", "Omar Farah", "canceled"],
  ["marcus", 1, "09:00", "cut", "Walt Jensen", "confirmed"],
  ["marcus", 1, "10:00", "fade", "Andre Miles", "confirmed"],
  ["marcus", 2, "11:00", "combo", "Jordan Hayes", "confirmed", "Same as last time"],
  ["elena", 1, "10:00", "combo", "Devon Clark", "confirmed"],
  ["elena", 1, "11:30", "beard", "Nate Olson", "confirmed"],
  ["elena", 3, "12:30", "kids", "Sam Whitaker", "confirmed"],
  ["tyler", 1, "11:00", "fade", "Chris Lund", "confirmed"],
  ["tyler", 1, "12:15", "cut", "Luis Ortega", "canceled"],
  // Same time as the canceled booking above: a canceled slot is free again.
  ["tyler", 1, "12:15", "cut", "Omar Farah", "confirmed"],
  ["tyler", 2, "14:00", "kids", "Megan Doyle", "confirmed"],
];

function workingDay(staff: StaffKey, today: string, nth: number): string {
  let date = today;
  for (let left = Math.abs(nth); left > 0; ) {
    date = addDays(date, Math.sign(nth));
    if (SHIFTS[staff][dayOfWeek(date)]) left--;
  }
  return date;
}

function toUtc(date: string, time: string): Date {
  const utc = localToUtc(date, time, TZ);
  if (!utc) throw new Error(`${date} ${time} does not exist in ${TZ}`);
  return utc;
}

const plusMins = (d: Date, mins: number) => new Date(d.getTime() + mins * 60_000);

async function clearSeed(tx: Tx): Promise<void> {
  const [existing] = await tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, SEED_SLUG));
  if (existing) {
    // Bookings first: they deliberately block deleting staff and services.
    await tx.delete(appointments).where(eq(appointments.tenantId, existing.id));
    await tx.delete(tenants).where(eq(tenants.id, existing.id));
  }
  for (const { email } of Object.values(PEOPLE)) await tx.delete(users).where(eq(users.email, email));
}

/** Creates the sample business, replacing any earlier copy. All or nothing. */
export async function seed(db: Database, password: string, now = new Date()): Promise<{ tenantId: string }> {
  const passwordHash = await hashPassword(password);
  const today = utcToLocal(now, TZ).date;

  return withSystem(db, async (tx) => {
    await clearSeed(tx);

    const userIds = {} as Record<keyof typeof PEOPLE, string>;
    for (const [key, person] of Object.entries(PEOPLE) as [keyof typeof PEOPLE, (typeof PEOPLE)["owner"]][]) {
      const [row] = await tx.insert(users).values({ ...person, passwordHash }).returning({ id: users.id });
      userIds[key] = row!.id;
    }

    const [tenant] = await tx
      .insert(tenants)
      .values({
        ownerUserId: userIds.owner,
        businessName: "Main Street Barber & Grooming",
        slug: SEED_SLUG,
        category: "barbershop",
        primaryColor: "#7A2E2E",
        phone: "(563) 555-0142",
        email: "hello@mainstreetbarber.example.com",
        address: "100 Example Main St",
        city: "Dubuque",
        state: "IA",
        zip: "52001",
        timezone: TZ,
        bookingLeadTimeMins: 60,
        cancellationWindowHours: 24,
        subscriptionStatus: "trialing",
      })
      .returning({ id: tenants.id });
    const tenantId = tenant!.id;

    const serviceIds = {} as Record<ServiceKey, string>;
    for (const [i, [key, service]] of (Object.entries(SERVICES) as [ServiceKey, (typeof SERVICES)[ServiceKey]][]).entries()) {
      const [row] = await tx.insert(services).values({ ...service, tenantId, sortOrder: i }).returning({ id: services.id });
      serviceIds[key] = row!.id;
    }

    const staffIds = {} as Record<StaffKey, string>;
    const staffUsers: Record<StaffKey, string> = { marcus: userIds.owner, elena: userIds.elena, tyler: userIds.tyler };
    for (const [i, key] of (Object.keys(STAFF) as StaffKey[]).entries()) {
      const [row] = await tx
        .insert(staffMembers)
        .values({ ...STAFF[key], tenantId, userId: staffUsers[key], sortOrder: i })
        .returning({ id: staffMembers.id });
      const staffId = row!.id;
      staffIds[key] = staffId;

      await tx.insert(staffSchedules).values(
        [0, 1, 2, 3, 4, 5, 6].flatMap((day) => {
          const shifts = SHIFTS[key][day];
          return (shifts ?? [["09:00", "17:00"] as [string, string]]).map(([startTime, endTime]) => ({
            tenantId,
            staffId,
            dayOfWeek: day,
            startTime,
            endTime,
            isWorking: shifts !== undefined,
          }));
        }),
      );
      await tx.insert(staffServices).values(
        (Object.entries(OFFERS[key]) as [ServiceKey, { price?: number; mins?: number }][]).map(([service, custom]) => ({
          tenantId,
          staffId,
          serviceId: serviceIds[service],
          customPriceCents: custom.price ?? null,
          customDurationMins: custom.mins ?? null,
        })),
      );
    }

    await tx.insert(availabilityOverrides).values([
      {
        tenantId,
        staffId: null,
        startDatetime: toUtc(addDays(today, 30), "00:00"),
        endDatetime: toUtc(addDays(today, 31), "00:00"),
        reason: "Closed for staff training",
      },
      {
        tenantId,
        staffId: staffIds.tyler,
        startDatetime: toUtc(workingDay("tyler", today, 4), "15:00"),
        endDatetime: toUtc(workingDay("tyler", today, 4), "19:00"),
        reason: "Dentist",
      },
    ]);

    await tx.insert(appointments).values(
      BOOKINGS.map(([staff, nth, time, serviceKey, customerName, status, notes], i) => {
        const service = SERVICES[serviceKey];
        const custom = OFFERS[staff][serviceKey];
        if (!custom) throw new Error(`${staff} does not offer ${serviceKey}`);
        const start = toUtc(workingDay(staff, today, nth), time);
        const end = plusMins(start, custom.mins ?? service.durationMins);
        const isJordan = customerName === PEOPLE.customer.fullName;
        return {
          tenantId,
          staffId: staffIds[staff],
          serviceId: serviceIds[serviceKey],
          customerUserId: isJordan ? userIds.customer : null,
          customerName,
          customerEmail: isJordan ? PEOPLE.customer.email : `${customerName.toLowerCase().replace(" ", ".")}@example.com`,
          customerPhone: `(563) 555-01${String(10 + i)}`,
          startDatetime: start,
          endDatetime: end,
          blockedUntil: plusMins(end, service.bufferAfterMins ?? 0),
          priceCents: custom.price ?? service.priceCents,
          status,
          notes: notes ?? null,
        };
      }),
    );
    return { tenantId };
  });
}

export const SEED_LOGINS = Object.values(PEOPLE).map(({ email, role }) => ({ email, role }));
