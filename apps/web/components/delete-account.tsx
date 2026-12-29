"use client";
import { useState } from "react";
import { request } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";
import { Button, Input, Notice } from "./ui";

export function DeleteAccount({ owner }: { owner: boolean }) {
  const [open, setOpen] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-4">
      <p className="text-muted">
        {owner
          ? "This deletes your business, booking page, team and booking history. It cancels upcoming bookings, refunds what customers paid online for them, and ends your subscription. It can't be undone."
          : "This deletes your account and cancels your upcoming bookings. It can't be undone."}
      </p>
      {!open ? (
        <Button kind="secondary" onClick={() => setOpen(true)}>Delete my account</Button>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const confirm = new FormData(e.currentTarget).get("confirm"); void run(async () => { await request("/api/users/me", "DELETE", { confirm }); window.location.assign("/"); }); }}>
          <Input label="Type DELETE to confirm" name="confirm" required autoComplete="off" />
          {error && <Notice kind="error">{error}</Notice>}
          <div className="flex gap-3"><Button type="submit" kind="danger" busy={busy}>Delete forever</Button><Button kind="secondary" disabled={busy} onClick={() => setOpen(false)}>Keep my account</Button></div>
        </form>
      )}
    </div>
  );
}
