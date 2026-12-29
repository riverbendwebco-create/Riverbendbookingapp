"use client";
import { useState } from "react";

const PEOPLE = [
  { name: "First available", times: ["9:00 AM", "9:15 AM", "10:30 AM", "11:00 AM", "1:15 PM", "2:00 PM", "3:30 PM", "4:45 PM"] },
  { name: "Marcus", times: ["9:00 AM", "10:30 AM", "2:00 PM"] },
  { name: "Elena", times: ["9:15 AM", "11:00 AM", "1:15 PM", "4:45 PM"] },
  { name: "Tyler", times: ["11:00 AM", "3:30 PM", "4:45 PM"] },
];

/** A working sample of the booking page, with made-up times. */
export function HeroDemo() {
  const [who, setWho] = useState(0);
  const [time, setTime] = useState<string | null>("10:30 AM");
  const person = PEOPLE[who]!;
  return (
    <div className="rounded-3xl bg-white p-6 text-ink sm:p-7">
      <p className="text-xl font-bold">Main Street Barber</p>
      <p className="text-muted">Classic Haircut, 30 min. Sample shop, try it.</p>
      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Barber">
        {PEOPLE.map((p, i) => (
          <button key={p.name} type="button" aria-pressed={i === who} onClick={() => { setWho(i); setTime(null); }} className="min-h-11 rounded-full border border-line px-4 font-semibold hover:bg-mist aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{p.name}</button>
        ))}
      </div>
      <div className="mt-5 grid min-h-40 grid-cols-2 content-start gap-2 sm:grid-cols-3" role="group" aria-label="Time">
        {person.times.map((t) => (
          <button key={t} type="button" aria-pressed={t === time} onClick={() => setTime(t)} className="min-h-11 rounded-lg border border-field font-semibold hover:bg-mist aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{t}</button>
        ))}
      </div>
      <p className="mt-4 min-h-6 font-semibold" aria-live="polite">{time ? `${time} with ${who === 0 ? "whoever is free" : person.name}` : "Pick a time"}</p>
    </div>
  );
}
