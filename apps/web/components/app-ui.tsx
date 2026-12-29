"use client";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { useId } from "react";
import { textOn } from "@rivbend/shared";

/** Parts for the customer app. Colors come from the .app variables in globals.css. */
export function BigButton({ busy, children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button type="button" {...props} disabled={props.disabled || busy} aria-busy={busy} className={`min-h-14 w-full rounded-2xl bg-(--accent) px-5 text-lg font-bold text-(--on-accent) transition active:scale-[0.98] disabled:opacity-40 ${className}`}>
      {busy ? "One moment…" : children}
    </button>
  );
}
export function TextButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className="min-h-11 font-semibold text-(--accent) disabled:text-(--off)" />;
}
export function AppInput({ label, optional, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; optional?: boolean }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex justify-between font-semibold">{label}{optional && <span className="font-normal text-(--soft)">Optional</span>}</label>
      <input id={id} {...props} className="min-h-14 w-full rounded-2xl border border-(--edge) bg-(--surface) px-4 text-lg text-(--fg) placeholder:text-(--off)" />
    </div>
  );
}
export function Problem({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-2xl bg-[#ffd9d4] px-4 py-3 font-semibold text-[#6d120b]">{children}</p>;
}
const initials = (name: string) => name.split(/\s+/).filter((w) => /^[a-z0-9]/i.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
/** A photo or logo, or initials when there isn't one. */
export function Tile({ name, src, color, round, size = "size-14" }: { name: string; src?: string | null; color?: string; round?: boolean; size?: string }) {
  const shape = `${size} shrink-0 ${round ? "rounded-full" : "rounded-2xl"}`;
  if (src) return <img src={src} alt="" className={`${shape} object-cover`} />;
  return <span aria-hidden="true" style={color ? { background: color, color: textOn(color) } : undefined} className={`${shape} grid place-items-center text-lg font-bold ${color ? "" : "bg-(--raised) text-(--accent)"}`}>{initials(name)}</span>;
}
export function Chevron({ back, className = "size-6" }: { back?: boolean; className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className={className}><path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} /></svg>;
}
