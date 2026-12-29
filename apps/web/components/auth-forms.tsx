"use client";
import Link from "next/link";
import { useState } from "react";
import { request } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";
import { Button, Input, Notice } from "./ui";

interface SignedIn {
  isAdmin: boolean;
  membership: object | null;
}
/** Only paths on this site, so a crafted link cannot send people elsewhere after sign-in. */
const safeNext = (next?: string) => (next && /^\/(?![/\\])/.test(next) ? next : null);
const home = (who: SignedIn) => (who.isAdmin ? "/admin" : who.membership ? "/dashboard" : "/onboarding");
const values = (form: HTMLFormElement) => Object.fromEntries(new FormData(form));

export function LoginForm({ next }: { next?: string }) {
  const { busy, error, run } = useAction();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const body = values(e.currentTarget); void run(async () => { const who = await request<SignedIn>("/api/auth/login", "POST", body); window.location.assign(safeNext(next) ?? home(who)); }); }}>
      <Input name="email" type="email" label="Email" autoComplete="email" required />
      <Input name="password" type="password" label="Password" autoComplete="current-password" required />
      {error && <Notice kind="error">{error}</Notice>}
      <Button type="submit" busy={busy} className="w-full">Sign in</Button>
      <p className="flex flex-wrap justify-between gap-2">
        <Link className="underline underline-offset-4" href="/forgot">Forgot your password?</Link>
        <Link className="underline underline-offset-4" href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}>Create an account</Link>
      </p>
    </form>
  );
}

export function SignupForm({ next }: { next?: string }) {
  const { busy, error, run } = useAction();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const body = values(e.currentTarget); void run(async () => { await request("/api/auth/signup", "POST", body); window.location.assign(safeNext(next) ?? "/onboarding"); }); }}>
      <Input name="fullName" label="Your name" autoComplete="name" required maxLength={120} />
      <Input name="email" type="email" label="Email" autoComplete="email" required />
      <Input name="password" type="password" label="Password" autoComplete="new-password" required minLength={10} hint="At least 10 characters" />
      {error && <Notice kind="error">{error}</Notice>}
      <Button type="submit" busy={busy} className="w-full">Create account</Button>
      <p>Already have an account? <Link className="underline underline-offset-4" href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>Sign in</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  if (sent) return <Notice kind="ok">If that email has an account, a reset link is on its way. It works for 30 minutes.</Notice>;
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const body = values(e.currentTarget); void run(async () => { await request("/api/auth/forgot", "POST", body); setSent(true); }); }}>
      <Input name="email" type="email" label="Email" autoComplete="email" required />
      {error && <Notice kind="error">{error}</Notice>}
      <Button type="submit" busy={busy} className="w-full">Send reset link</Button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { busy, error, run } = useAction();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const body = { token, ...values(e.currentTarget) }; void run(async () => { window.location.assign(home(await request<SignedIn>("/api/auth/reset", "POST", body))); }); }}>
      <Input name="password" type="password" label="New password" autoComplete="new-password" required minLength={10} hint="At least 10 characters. This signs you out everywhere else." />
      {error && <Notice kind="error">{error}</Notice>}
      <Button type="submit" busy={busy} className="w-full">Save password</Button>
    </form>
  );
}

export function JoinButton({ token }: { token: string }) {
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-4">
      {error && <Notice kind="error">{error}</Notice>}
      <Button busy={busy} className="w-full" onClick={() => run(async () => { await request(`/api/invite/${token}`, "POST"); window.location.assign("/dashboard"); })}>Join the team</Button>
    </div>
  );
}
