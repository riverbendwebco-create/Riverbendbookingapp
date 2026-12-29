import type { Metadata } from "next";
import { ResetForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Choose a new password" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <AuthShell title="Choose a new password"><ResetForm token={(await params).token} /></AuthShell>;
}
