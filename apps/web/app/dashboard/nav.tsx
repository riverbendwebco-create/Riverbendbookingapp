"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/dashboard", "Calendar"],
  ["/dashboard/services", "Services"],
  ["/dashboard/team", "Team and hours"],
  ["/dashboard/payments", "Payments"],
  ["/dashboard/website", "Your website"],
  ["/dashboard/settings", "Settings"],
  ["/dashboard/billing", "Billing"],
] as const;

export function NavLinks({ owner }: { owner: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Dashboard" className="mx-auto flex max-w-6xl overflow-x-auto px-3">
      {(owner ? LINKS : LINKS.slice(0, 1)).map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="flex min-h-12 shrink-0 items-center border-b-4 border-transparent px-3 hover:text-sand aria-[current=page]:border-sand aria-[current=page]:font-bold">{label}</Link>
      ))}
    </nav>
  );
}
