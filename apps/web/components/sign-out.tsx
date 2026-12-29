"use client";
import { request } from "@/lib/client/request";

export function SignOut() {
  return (
    <button type="button" className="min-h-11 px-2 text-white underline underline-offset-4" onClick={async () => { await request("/api/auth/logout", "POST").catch(() => {}); window.location.assign("/"); }}>
      Sign out
    </button>
  );
}
