import Link from "next/link";
import type { ReactNode } from "react";
import { Mark } from "./brand";

const SAFE = "pt-[max(0.75rem,env(safe-area-inset-top))]";

/** The first screen people see: their phone number, with Owner login in the corner. */
export function PhoneScreen({ children }: { children: ReactNode }) {
  return (
    <div className="app app-night flex min-h-dvh flex-col">
      <header className={`mx-auto flex w-full max-w-5xl items-center justify-between px-6 ${SAFE}`}>
        <span className="flex items-center gap-2.5 text-xl font-semibold tracking-tight"><Mark light /> Rivbend</span>
        <Link href="/login" className="inline-flex min-h-11 items-center rounded-full border border-(--field) px-5 font-semibold transition hover:bg-white hover:text-black">Owner login</Link>
      </header>
      <main className="mx-auto w-full max-w-md grow px-6 pb-12 pt-[clamp(3rem,14dvh,9rem)]">{children}</main>
      <footer className="mx-auto flex w-full max-w-5xl justify-between px-6 pb-[max(1rem,env(safe-area-inset-bottom))] text-sm text-(--soft)">
        <Link className="inline-flex min-h-11 items-center hover:text-white" href="/business">For businesses</Link>
        <Link className="inline-flex min-h-11 items-center hover:text-white" href="/privacy">Privacy</Link>
      </footer>
    </div>
  );
}

const TABS = {
  book: ["/", "Book", "M12 5v14M5 12h14"],
  bookings: ["/bookings", "Bookings", "M4 6.500h16v13.500H4zM4 10.500h16M8 3.500v4M16 3.500v4"],
  account: ["/account", "Account", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.8-3.800 3.800-5.500 7.500-5.500s6.700 1.700 7.500 5.500"],
} as const;

/** The three places a signed-in customer can go: along the bottom on a phone, across the top on a computer. */
export function AppPage({ tab, title, children }: { tab: keyof typeof TABS; title: string; children: ReactNode }) {
  const here = (key: string) => (key === tab ? "page" as const : undefined);
  return (
    <div className="app flex min-h-dvh flex-col">
      <header className={`mx-auto flex w-full max-w-2xl items-center justify-between px-6 ${SAFE}`}>
        <Link href="/" className="flex min-h-11 items-center gap-2.5 text-xl font-semibold tracking-tight"><Mark /> Rivbend</Link>
        <nav aria-label="Main" className="hidden gap-8 sm:flex">
          {Object.entries(TABS).map(([key, [href, label]]) => <Link key={key} href={href} aria-current={here(key)} className="inline-flex min-h-11 items-center border-b border-transparent text-(--soft) hover:text-(--fg) aria-[current=page]:border-(--fg) aria-[current=page]:font-semibold aria-[current=page]:text-(--fg)">{label}</Link>)}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-2xl grow px-6 pb-12 pt-8 sm:pt-12">
        <h1 className="mb-7 text-balance text-4xl font-semibold leading-[1.05] tracking-tight">{title}</h1>
        {children}
      </main>
      <nav aria-label="Main" className="sticky bottom-0 grid grid-cols-3 border-t border-(--edge) bg-(--bg) pb-[env(safe-area-inset-bottom)] sm:hidden">
        {Object.entries(TABS).map(([key, [href, label, path]]) => (
          <Link key={key} href={href} aria-current={here(key)} className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs text-(--soft) aria-[current=page]:font-semibold aria-[current=page]:text-(--fg)">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={key === tab ? 2 : 1.5} strokeLinecap="round" strokeLinejoin="round" className="size-6"><path d={path} /></svg>
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
