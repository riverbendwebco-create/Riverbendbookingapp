import { formatPhone } from "@rivbend/shared";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { DeleteAccount } from "@/components/delete-account";
import { LinkButton } from "@/components/ui";
import { currentMembership, currentUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Delete your account" };
export default async function Page() {
  const user = await currentUser();
  return (
    <AuthShell title="Delete your account">
      {user ? <><p className="mb-4">You&apos;re signed in as {user.email ?? formatPhone(user.phoneLogin!)}.</p><DeleteAccount owner={(await currentMembership())?.role === "owner"} /></>
        : <><p className="mb-5">Sign in to delete your Rivbend account and the personal details in it. You can also do this in the app, under Account.</p><LinkButton href="/">Sign in with your phone number</LinkButton><LinkButton kind="secondary" className="mt-3" href="/login?next=/delete-account">Owner login</LinkButton></>}
    </AuthShell>
  );
}
