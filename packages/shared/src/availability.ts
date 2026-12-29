import { SLOT_INTERVAL_MINS } from "./constants";
import { dayOfWeek, localToUtc, type LocalDate } from "./time";

export interface Interval {
  start: Date;
  end: Date;
}

export interface Shift {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isWorking: boolean;
}

export interface StaffAvailability {
  id: string;
  /** This person's own duration for the service, if they have one. */
  durationMins: number;
  bufferAfterMins: number;
  shifts: Shift[];
  /** Existing bookings. `end` includes the booking's buffer. */
  busy: Interval[];
  /** Closures and time off, including closures of the whole business. */
  timeOff: Interval[];
}

export interface SlotQuery {
  timeZone: string;
  date: LocalDate;
  now: Date;
  leadTimeMins: number;
  staff: StaffAvailability[];
  /** Also list times nobody is free, with no staffIds, so a calendar can gray them out. */
  includeTaken?: boolean;
}

export interface Slot {
  start: Date;
  /** HH:MM in the business's time zone. */
  time: string;
  /** Everyone who is free then, in the order given. */
  staffIds: string[];
}

const DAY_MINS = 24 * 60;
const toMins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const toHhmm = (mins: number) =>
  `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
const overlaps = (start: number, end: number, other: Interval) =>
  start < other.end.getTime() && end > other.start.getTime();

/** Working hours for one day, with back-to-back shifts joined. */
function workingHours(shifts: Shift[], day: number): { from: number; to: number }[] {
  const joined: { from: number; to: number }[] = [];
  const today = shifts
    .filter((s) => s.isWorking && s.dayOfWeek === day)
    .map((s) => ({ from: toMins(s.startTime), to: toMins(s.endTime) }))
    .sort((a, b) => a.from - b.from);
  for (const shift of today) {
    const last = joined.at(-1);
    if (last && shift.from <= last.to) last.to = Math.max(last.to, shift.to);
    else joined.push({ ...shift });
  }
  return joined;
}

/**
 * Bookable start times on one local date, every 15 minutes on the clock.
 *
 * The service itself must fit inside a shift and avoid time off. Its buffer
 * must avoid other bookings but may run past closing time.
 */
export function getSlots({ timeZone, date, now, leadTimeMins, staff, includeTaken = false }: SlotQuery): Slot[] {
  const day = dayOfWeek(date);
  const earliest = now.getTime() + leadTimeMins * 60_000;
  const people = staff.map((s) => ({ ...s, hours: workingHours(s.shifts, day) }));
  const slots: Slot[] = [];

  for (let mins = 0; mins < DAY_MINS; mins += SLOT_INTERVAL_MINS) {
    const candidates = people.filter((p) =>
      p.hours.some((h) => mins >= h.from && mins + p.durationMins <= h.to),
    );
    if (candidates.length === 0) continue;

    const time = toHhmm(mins);
    const start = localToUtc(date, time, timeZone);
    // Null when the clocks skip this time.
    if (!start || start.getTime() < (includeTaken ? now.getTime() : earliest)) continue;

    const from = start.getTime();
    const free = from < earliest ? [] : candidates.filter((p) => {
      const end = from + p.durationMins * 60_000;
      const blockedUntil = end + p.bufferAfterMins * 60_000;
      return !p.timeOff.some((t) => overlaps(from, end, t)) && !p.busy.some((b) => overlaps(from, blockedUntil, b));
    });
    if (free.length > 0 || includeTaken) slots.push({ start, time, staffIds: free.map((p) => p.id) });
  }
  return slots;
}
