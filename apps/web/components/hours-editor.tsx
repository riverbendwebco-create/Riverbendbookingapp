"use client";
import { DAY_NAMES, type ScheduleInput } from "@rivbend/shared";

/** Monday first, the way shops write their hours. */
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const TIME = "min-h-11 rounded-lg border border-[#8497a5] px-2 text-base";

export const defaultHours = (): ScheduleInput[] =>
  [1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, startTime: "09:00", endTime: "17:00", isWorking: true }));

export function HoursEditor({ value, onChange }: { value: ScheduleInput[]; onChange: (v: ScheduleInput[]) => void }) {
  const working = value.filter((s) => s.isWorking);
  const day = (d: number) => working.filter((s) => s.dayOfWeek === d).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const replace = (d: number, shifts: ScheduleInput[]) => onChange([...working.filter((s) => s.dayOfWeek !== d), ...shifts]);
  return (
    <div className="divide-y divide-line border-y border-line">
      {ORDER.map((d) => {
        const shifts = day(d);
        const name = DAY_NAMES[d]!;
        const set = (i: number, patch: Partial<ScheduleInput>) => replace(d, shifts.map((s, j) => (i === j ? { ...s, ...patch } : s)));
        return (
          <div key={d} className="grid gap-2 py-3 sm:grid-cols-[9rem_1fr]">
            <label className="flex min-h-11 items-center gap-3 font-semibold">
              <input type="checkbox" className="size-5 accent-river" checked={shifts.length > 0} onChange={(e) => replace(d, e.target.checked ? [{ dayOfWeek: d, startTime: "09:00", endTime: "17:00", isWorking: true }] : [])} />
              {name}
            </label>
            <div className="space-y-2">
              {shifts.length === 0 && <p className="flex min-h-11 items-center text-muted">Closed</p>}
              {shifts.map((s, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <input type="time" step={300} required aria-label={`${name} start`} className={TIME} value={s.startTime} onChange={(e) => set(i, { startTime: e.target.value })} />
                  <span>to</span>
                  <input type="time" step={300} required aria-label={`${name} end`} className={TIME} value={s.endTime} onChange={(e) => set(i, { endTime: e.target.value })} />
                  {i > 0 && <button type="button" className="min-h-11 px-2 underline underline-offset-4" onClick={() => replace(d, shifts.filter((_, j) => j !== i))}>Remove</button>}
                  {i === shifts.length - 1 && shifts.length < 4 && s.endTime < "22:00" && (
                    <button type="button" className="min-h-11 px-2 text-river underline underline-offset-4" onClick={() => replace(d, [...shifts, { dayOfWeek: d, startTime: `${String(Number(s.endTime.slice(0, 2)) + 1).padStart(2, "0")}:00`, endTime: `${String(Math.min(23, Number(s.endTime.slice(0, 2)) + 3)).padStart(2, "0")}:00`, isWorking: true }])}>Add a break</button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
