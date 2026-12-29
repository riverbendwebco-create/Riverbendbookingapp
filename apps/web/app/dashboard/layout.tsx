import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import { SignOut } from "@/components/sign-out";
import { requireMember } from "@/lib/server/guard";
import { NavLinks, SettingsLinks } from "./nav";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Layout({ children }: { children: ReactNode }) {
  const { role } = await requireMember();
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between px-5 pt-2 sm:py-2"><Brand href="/dashboard" /><NavLinks owner={role === "owner"} /><SignOut /></div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8"><SettingsLinks />{children}</main>
    </>
  );
}
