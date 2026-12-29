import type { Metadata } from "next";
import { SignupForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Create an account" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AuthShell title="Create your account"><SignupForm next={(await searchParams).next} /></AuthShell>;
}
