"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const SETTINGS = [["/dashboard/settings", "Business"], ["/dashboard/website", "Website"], ["/dashboard/payments", "Payments"], ["/dashboard/billing", "Billing"]] as const;
const LINKS = [["/dashboard", "Calendar"], ["/dashboard/services", "Services"], ["/dashboard/team", "Team"], ["/dashboard/settings", "Settings"]] as const;
const inSettings = (path: string) => SETTINGS.some(([href]) => href === path);

export function NavLinks({ owner }: { owner: boolean }) {
  const path = usePathname();
  const at = inSettings(path) ? "/dashboard/settings" : path;
  if (!owner) return null;
  return (
    <nav aria-label="Dashboard" className="order-last flex w-full justify-between sm:order-none sm:w-auto sm:gap-8">
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={at === href ? "page" : undefined} className="inline-flex min-h-12 items-center border-b-2 border-transparent text-muted hover:text-ink aria-[current=page]:border-ink aria-[current=page]:font-semibold aria-[current=page]:text-ink">{label}</Link>
      ))}
    </nav>
  );
}

/** Everything an owner sets up once lives under Settings. */
export function SettingsLinks() {
  const path = usePathname();
  if (!inSettings(path)) return null;
  return (
    <nav aria-label="Settings" className="mb-8 flex flex-wrap gap-2">
      {SETTINGS.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 hover:border-ink aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-white">{label}</Link>)}
    </nav>
  );
}
