"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Notice } from "@/components/ui";
import { request } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";

export function CancelBooking({ token, refund }: { token: string; refund: string | null }) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  const router = useRouter();
  if (!asking) return <Button kind="secondary" onClick={() => setAsking(true)}>Cancel booking</Button>;
  return (
    <div className="space-y-4">
      <p className="font-semibold">Cancel this booking?{refund && ` Your ${refund} will be refunded to your card.`}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button kind="danger" busy={busy} onClick={() => run(async () => { await request(`/api/booking/${token}/cancel`, "POST"); router.refresh(); })}>Yes, cancel it</Button>
        <Button kind="secondary" disabled={busy} onClick={() => setAsking(false)}>Keep it</Button>
      </div>
    </div>
  );
}
