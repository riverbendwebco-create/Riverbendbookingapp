import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import { SignOut } from "@/components/sign-out";
import { requireMember } from "@/lib/server/guard";
import { NavLinks } from "./nav";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Layout({ children }: { children: ReactNode }) {
  const { role } = await requireMember();
  return (
    <>
      <header className="bg-river-deep text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-2"><Brand href="/dashboard" light /><SignOut /></div>
        <NavLinks owner={role === "owner"} />
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </>
  );
}
