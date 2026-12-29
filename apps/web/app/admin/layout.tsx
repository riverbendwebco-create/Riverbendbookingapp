import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import { SignOut } from "@/components/sign-out";
import { requireAdmin } from "@/lib/server/guard";

export const metadata: Metadata = { title: "Admin" };
export default async function Layout({ children }: { children: ReactNode }) {
  await requireAdmin();
  return (
    <>
      <header className="bg-river-deep text-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-2"><Brand href="/admin" light /><SignOut /></div></header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </>
  );
}
