/** Calendar date with no time or zone, as YYYY-MM-DD. */
export type LocalDate = string;

/** Kept, because making one is slow and a month of times needs thousands of lookups. */
const clocks = new Map<string, Intl.DateTimeFormat>();
function clockFor(timeZone: string): Intl.DateTimeFormat {
  const known = clocks.get(timeZone);
  if (known) return known;
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  clocks.set(timeZone, clock);
  return clock;
}

function wallClock(instant: Date, timeZone: string): Record<string, string> {
  const parts = clockFor(timeZone).formatToParts(instant);
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

/** The date and HH:MM a clock on the wall in `timeZone` shows at `instant`. */
export function utcToLocal(instant: Date, timeZone: string): { date: LocalDate; time: string } {
  const p = wallClock(instant, timeZone);
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

function offsetMs(instantMs: number, timeZone: string): number {
  const p = wallClock(new Date(instantMs), timeZone);
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!);
  return asUtc - Math.floor(instantMs / 1000) * 1000;
}

/**
 * Converts a business's local date and HH:MM to UTC.
 * Returns null for times skipped when clocks go forward. For times that happen
 * twice when clocks go back, returns the first.
 */
export function localToUtc(date: LocalDate, time: string, timeZone: string): Date | null {
  const wall = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(wall)) throw new RangeError(`Invalid local time: ${date} ${time}`);
  const DAY = 86_400_000;
  const candidates = [offsetMs(wall - DAY, timeZone), offsetMs(wall + DAY, timeZone)]
    .map((offset) => wall - offset)
    .sort((a, b) => a - b);
  for (const ms of candidates) {
    const local = utcToLocal(new Date(ms), timeZone);
    if (local.date === date && local.time === time) return new Date(ms);
  }
  return null;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, matching staff_schedules.day_of_week. */
export function dayOfWeek(date: LocalDate): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}
