"use client";
import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <AuthShell title="Something went wrong"><p className="mb-5">This page didn&apos;t load. Nothing you saved was lost.</p><Button onClick={reset}>Try again</Button></AuthShell>;
}
