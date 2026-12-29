"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Checkbox, Notice } from "@/components/ui";
import { request } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";

export function PaymentSettings({ connected, available, requireDeposit, withDeposit }: { connected: boolean; available: boolean; requireDeposit: boolean; withDeposit: number }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  if (!connected) {
    return (
      <div className="space-y-4">
        <p>Without Square, customers book online and pay you in person.</p>
        {available
          ? <a href="/api/square/oauth/start" className="inline-flex min-h-12 items-center rounded-lg bg-river px-5 font-semibold text-white hover:bg-river-deep">Connect Square</a>
          : <Notice kind="warn">Square test keys haven&apos;t been added to this server yet, so connecting is off.</Notice>}
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <Notice kind="ok">Square is connected.</Notice>
      <div>
        <Checkbox label="Require a deposit to book" hint={withDeposit ? `Applies to your ${withDeposit} ${withDeposit === 1 ? "service" : "services"} with a deposit amount.` : "Set a deposit amount on a service for this to take effect."} checked={requireDeposit} disabled={busy} onChange={(e) => { const on = e.target.checked; void run(async () => { await request("/api/owner/business", "PATCH", { requireDeposit: on }); router.refresh(); }); }} />
        <p className="text-muted">To require full payment, set a service&apos;s deposit to its full price.</p>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {asking ? (
        <div className="space-y-3"><p className="font-semibold">Disconnect Square? Customers won&apos;t be able to pay online, and you&apos;ll need to refund past payments in Square.</p><div className="flex gap-3"><Button kind="danger" busy={busy} onClick={() => run(async () => { await request("/api/square/disconnect", "POST"); setAsking(false); router.refresh(); })}>Disconnect</Button><Button kind="secondary" onClick={() => setAsking(false)}>Keep it</Button></div></div>
      ) : <Button kind="secondary" onClick={() => setAsking(true)}>Disconnect Square</Button>}
    </div>
  );
}
