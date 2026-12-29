import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { currentMembership, currentUser } from "@/lib/server/session";
import { Wizard } from "./wizard";

export const metadata: Metadata = { title: "Set up your business" };
export default async function Page() {
  const user = await currentUser();
  if (!user?.email) redirect("/signup");
  if (await currentMembership()) redirect("/dashboard");
  return (
    <>
      <header className="border-b border-line"><div className="mx-auto max-w-2xl px-5 py-3"><Brand /></div></header>
      <main className="mx-auto max-w-2xl px-5 py-8"><Wizard ownerName={user.fullName} email={user.email} /></main>
    </>
  );
}
