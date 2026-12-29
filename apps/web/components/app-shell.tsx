import Link from "next/link";
import type { ReactNode } from "react";
import { Mark } from "./brand";

const SAFE = "pt-[max(0.75rem,env(safe-area-inset-top))]";

/** The first screen people see: their phone number, with Owner login in the corner. */
export function PhoneScreen({ children }: { children: ReactNode }) {
  return (
    <div className="app relative flex min-h-dvh flex-col overflow-hidden">
      <svg aria-hidden="true" viewBox="0 0 800 600" preserveAspectRatio="xMidYMax slice" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 w-full opacity-70">
        <path d="M800 120C620 90 560 210 600 320S560 520 340 520 60 540 0 580v20h800z" fill="#062040" />
        <path d="M800 250C680 240 650 320 680 400S610 560 400 560 80 575 0 596v4h800z" fill="#0c3561" />
        <path d="M800 370c-70 0-90 50-70 110S640 584 470 584 120 590 0 600h800z" fill="#1b6aa6" />
      </svg>
      <header className={`relative mx-auto flex w-full max-w-5xl items-center justify-between px-5 ${SAFE}`}>
        <span className="flex items-center gap-2 text-xl font-bold tracking-tight"><Mark light /> Rivbend</span>
        <Link href="/login" className="inline-flex min-h-11 items-center rounded-full border border-(--edge) bg-(--surface) px-4 font-semibold hover:bg-(--raised)">Owner login</Link>
      </header>
      <main className="relative mx-auto w-full max-w-md grow px-5 pb-40 pt-[clamp(2rem,9dvh,6rem)]">{children}</main>
      <Legal />
    </div>
  );
}
export function Legal() {
  return (
    <footer className="relative mx-auto flex w-full max-w-5xl flex-wrap gap-x-6 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] text-sm">
      <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href="/business">Rivbend for businesses</Link>
      <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href="/privacy">Privacy</Link>
      <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href="/delete-account">Delete account</Link>
    </footer>
  );
}
