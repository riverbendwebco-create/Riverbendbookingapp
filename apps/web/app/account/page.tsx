import { formatPhone } from "@rivbend/shared";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppPage } from "@/components/app-shell";
import { Chevron } from "@/components/app-ui";
import { SignOut } from "@/components/sign-out";
import { currentMembership, currentUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Account" };

export default async function Page() {
  const user = await currentUser();
  if (!user) redirect("/");
  const links = [
    ...((await currentMembership()) ? [["/dashboard", "My business"]] : []),
    ["mailto:riverbendwebco@gmail.com", "Contact us"],
    ["/privacy", "Privacy"],
    ["/delete-account", "Delete account"],
  ] as [string, string][];
  return (
    <AppPage tab="account" title={user.fullName || "Account"}>
      <p className="-mt-4 mb-8 text-lg text-(--soft)">{user.phoneLogin ? formatPhone(user.phoneLogin) : user.email}</p>
      <ul className="mb-8 divide-y divide-(--edge) border-y border-(--edge)">
        {links.map(([href, label]) => <li key={href}><a href={href} className="flex min-h-16 items-center justify-between text-lg">{label}<Chevron className="size-5 text-(--soft)" /></a></li>)}
      </ul>
      <SignOut />
    </AppPage>
  );
}
