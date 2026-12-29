"use client";
import { addMonths, BOOKING_HORIZON_DAYS, addDays, byPartOfDay, formatDate, formatTime, monthSquares, startOfMonth, type CalendarDay } from "@rivbend/shared";
import { useRef } from "react";
import { Chevron, Problem, TextButton } from "./app-ui";

interface Props {
  today: string;
  timeZone: string;
  month: string;
  days: CalendarDay[] | null;
  date: string | null;
  start: string | null;
  error: string | null;
  onMonth: (first: string) => void;
  onDate: (date: string) => void;
  onStart: (start: string) => void;
  onRetry: () => void;
}
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** A month calendar, then every time that day. Taken times stay visible but can't be picked. */
export function WhenPicker({ today, timeZone, month, days, date, start, error, onMonth, onDate, onStart, onRetry }: Props) {
  const times = useRef<HTMLElement>(null);
  const byDate = new Map(days?.map((d) => [d.date, d]));
  const day = date ? byDate.get(date) : undefined;
  const last = startOfMonth(addDays(today, BOOKING_HORIZON_DAYS));
  const nothingOpen = days && !days.some((d) => d.slots.some((s) => s.open));
  const arrow = "grid size-12 place-items-center rounded-full hover:bg-(--surface) disabled:opacity-30";
  const pickDate = (d: string) => {
    onDate(d);
    // On a phone the times sit below the calendar, so bring them into view.
    if (times.current && times.current.getBoundingClientRect().top > window.innerHeight * 0.45) times.current.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:items-start lg:gap-16">
      <section aria-label="Day">
        <div className="mb-2 flex items-center justify-between">
          <button type="button" aria-label="Earlier month" disabled={month <= startOfMonth(today)} onClick={() => onMonth(addMonths(month, -1))} className={arrow}><Chevron back /></button>
          <h2 className="text-xl font-semibold" aria-live="polite">{formatDate(month, { month: "long", year: "numeric" })}</h2>
          <button type="button" aria-label="Later month" disabled={month >= last} onClick={() => onMonth(addMonths(month, 1))} className={arrow}><Chevron /></button>
        </div>
        <div className="grid grid-cols-7 text-center">
          {WEEKDAYS.map((d) => <span key={d} aria-hidden="true" className="py-2 text-sm text-(--soft)">{d.slice(0, 3)}</span>)}
          {monthSquares(month, today).map((d, i) => {
            if (!d) return <span key={i} />;
            const slots = byDate.get(d)?.slots ?? [];
            const open = slots.some((s) => s.open);
            const picked = d === date;
            const note = d < today ? "past" : !days ? "loading" : open ? "times open" : slots.length ? "fully booked" : "closed";
            return (
              <button key={d} type="button" disabled={slots.length === 0} aria-pressed={picked} aria-label={`${formatDate(d, { weekday: "long", month: "long", day: "numeric" })}, ${note}`} onClick={() => pickDate(d)}
                className={`relative mx-auto grid aspect-square w-full max-w-14 place-items-center rounded-full text-lg transition ${picked ? "bg-(--accent) font-semibold text-(--on-accent)" : open ? "font-semibold hover:bg-(--raised)" : "text-(--off) opacity-60"} ${!days && d >= today ? "animate-pulse" : ""}`}>
                {Number(d.slice(8))}
              </button>
            );
          })}
        </div>
      </section>

      <section ref={times} aria-label="Time" className="scroll-mt-4" aria-busy={!days && !error}>
        {error ? <div className="space-y-2"><Problem>{error}</Problem><TextButton onClick={onRetry}>Try again</TextButton></div>
          : !days ? <div className="grid grid-cols-3 gap-2" role="status" aria-label="Finding open times">{Array.from({ length: 9 }, (_, i) => <span key={i} className="h-16 animate-pulse rounded-2xl bg-(--surface)" />)}</div>
          : !day ? <div className="space-y-2"><p className="text-lg">{nothingOpen ? "Nothing is open this month." : "Choose a day to see its times."}</p>{nothingOpen && month < last && <TextButton onClick={() => onMonth(addMonths(month, 1))}>Look at {formatDate(addMonths(month, 1), { month: "long" })}</TextButton>}</div>
          : (
            <div key={day.date} className="app-in space-y-6">
              <div>
                <h2 className="text-xl font-semibold">{formatDate(day.date, { weekday: "long", month: "long", day: "numeric" })}</h2>
                {!day.slots.some((s) => s.open) && <p className="text-(--soft)">Fully booked. Please choose another day.</p>}
              </div>
              {byPartOfDay(day.slots).map((part) => (
                <div key={part.name}>
                  <h3 className="mb-2 text-(--soft)">{part.name}</h3>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3">
                    {part.slots.map((s) => (
                      <button key={s.start} type="button" disabled={!s.open} aria-pressed={s.start === start} onClick={() => onStart(s.start)}
                        className={`flex min-h-16 flex-col items-center justify-center rounded-2xl leading-tight transition ${!s.open ? "bg-(--surface) text-(--off)" : s.start === start ? "bg-(--accent) font-semibold text-(--on-accent)" : "border border-(--fg) font-semibold hover:bg-(--accent) hover:text-(--on-accent) active:scale-95"}`}>
                        <span className={s.open ? "text-lg" : "text-base"}>{formatTime(s.start, timeZone)}</span>
                        {!s.open && <span className="text-xs">Not available</span>}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
      </section>
    </div>
  );
}
