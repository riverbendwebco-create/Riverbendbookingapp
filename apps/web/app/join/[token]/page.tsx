import { eq } from "drizzle-orm";
import { schema, withSystem } from "@rivbend/db";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { JoinButton } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";
import { Notice } from "@/components/ui";
import { getDb } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { verify } from "@/lib/server/signed";

export const metadata: Metadata = { title: "Join a team" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const claims = await verify<{ tenantId: string; staffId: string }>("invite", token);
  if (!claims) return <AuthShell title="Join a team"><Notice kind="error">This invitation has expired. Ask the owner for a new one.</Notice></AuthShell>;
  const user = await currentUser();
  if (!user?.email) redirect(`/signup?next=${encodeURIComponent(`/join/${token}`)}`);
  const [tenant] = await withSystem(getDb(), (tx) => tx.select({ name: schema.tenants.businessName }).from(schema.tenants).where(eq(schema.tenants.id, claims.tenantId)));
  return (
    <AuthShell title={`Join ${tenant?.name ?? "the team"}`}>
      <p className="mb-5">You&apos;re signed in as {user.email}. Joining lets you see and manage your own bookings.</p>
      <JoinButton token={token} />
    </AuthShell>
  );
}
