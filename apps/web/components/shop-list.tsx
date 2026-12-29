"use client";
import { CATEGORY_LABELS } from "@rivbend/shared";
import Link from "next/link";
import { useEffect, useState } from "react";
import { request } from "@/lib/client/request";
import type { searchBusinesses } from "@/lib/server/businesses";
import { Chevron, Problem, Tile } from "./app-ui";

type Shop = Awaited<ReturnType<typeof searchBusinesses>>[number];

export function ShopList({ first }: { first: Shop[] }) {
  const [text, setText] = useState("");
  const [shops, setShops] = useState(first);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const q = text.trim();
    if (!q) { setShops(first); setFailed(false); return; }
    let current = true;
    const timer = setTimeout(() => {
      request<{ businesses: Shop[] }>(`/api/public/businesses?q=${encodeURIComponent(q)}`)
        .then((r) => { if (current) { setShops(r.businesses); setFailed(false); } }, () => current && setFailed(true));
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [text, first]);
  return (
    <div className="space-y-4">
      <input type="search" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search for a business" placeholder="Search by name, city or type" className="min-h-14 w-full rounded-2xl border border-(--field) bg-(--bg) px-5 text-lg placeholder:text-(--soft)" />
      {failed && <Problem>We couldn&apos;t search just now. Please try again.</Problem>}
      {shops.length === 0 && <p className="py-4 text-(--soft)">{text.trim() ? "Nothing matches that. Try the business's name or its city." : "No businesses are taking bookings yet."}</p>}
      <ul className="divide-y divide-(--edge)">
        {shops.map((b) => (
          <li key={b.slug}>
            <Link href={`/book/${b.slug}`} className="group flex min-h-24 items-center gap-4 py-4">
              <Tile name={b.businessName} src={b.logoUrl} />
              <span className="grow"><span className="block text-xl font-semibold leading-tight group-hover:underline group-hover:underline-offset-4">{b.businessName}</span><span className="mt-1 block text-(--soft)">{[CATEGORY_LABELS[b.category as keyof typeof CATEGORY_LABELS], [b.city, b.state].filter(Boolean).join(", ")].filter(Boolean).join(" in ")}</span></span>
              <Chevron className="size-5 text-(--soft)" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
