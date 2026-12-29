import { addDays, dayOfWeek, type LocalDate } from "./time";

/** One start time on the booking calendar. Not open means taken, too soon or time off. */
export interface CalendarSlot {
  start: string;
  time: string;
  open: boolean;
}
export interface CalendarDay {
  date: LocalDate;
  /** Empty when nobody works that day. */
  slots: CalendarSlot[];
}

export const startOfMonth = (date: LocalDate): LocalDate => `${date.slice(0, 7)}-01`;
export function addMonths(first: LocalDate, months: number): LocalDate {
  const [y, m] = first.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 10);
}
/** The month as a Sunday-first calendar, with null for each blank square before the 1st. Weeks that are over by `today` are left out. */
export function monthSquares(first: LocalDate, today: LocalDate): (LocalDate | null)[] {
  const next = addMonths(first, 1);
  const squares: (LocalDate | null)[] = Array.from({ length: dayOfWeek(first) }, () => null);
  for (let d = first; d < next; d = addDays(d, 1)) squares.push(d);
  while (squares.length > 7 && squares.slice(0, 7).every((d) => d === null || d < today)) squares.splice(0, 7);
  return squares;
}

const PARTS = [["Morning", "00:00", "12:00"], ["Afternoon", "12:00", "17:00"], ["Evening", "17:00", "24:00"]] as const;
/** Morning, afternoon and evening, leaving out any with no times. */
export const byPartOfDay = (slots: CalendarSlot[]) =>
  PARTS.map(([name, from, to]) => ({ name, slots: slots.filter((s) => s.time >= from && s.time < to) })).filter((p) => p.slots.length > 0);

/** Formats a date with no time attached, such as "Wednesday, December 30". */
export const formatDate = (date: LocalDate, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(new Date(`${date}T12:00:00Z`));
