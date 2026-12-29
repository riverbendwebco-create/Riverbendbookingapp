"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CardForm, type CardFormProps } from "@/components/card-form";
import { Button, Notice } from "@/components/ui";
import { request } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";

type Props = Pick<CardFormProps, "applicationId" | "locationId" | "contact"> & { hasSubscription: boolean; ending: boolean; firstChargeNow: boolean };

export function BillingForm({ hasSubscription, ending, firstChargeNow, ...card }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<"card" | "cancel" | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const submit = async (input: { sourceId: string; attemptId: string }) => {
    await request("/api/billing", hasSubscription ? "PUT" : "POST", input);
    setMode(null);
    setSaved(true);
    router.refresh();
  };
  if (!hasSubscription) {
    return (
      <>
        <p className="mb-4">{firstChargeNow ? "Your card is charged $25 today, then every month until you cancel." : "You won't be charged until your trial ends. After that it's $25 every month until you cancel."}</p>
        <CardForm {...card} label={firstChargeNow ? "Pay $25 and start" : "Save card and start plan"} submit={submit} />
      </>
    );
  }
  return (
    <div className="space-y-5">
      {saved && <Notice kind="ok">Your card is saved.</Notice>}
      {mode === "card" ? <CardForm {...card} label="Save new card" submit={submit} /> : <Button kind="secondary" onClick={() => setMode("card")}>Update card</Button>}
      {!ending && (mode === "cancel" ? (
        <div className="space-y-3"><p className="font-semibold">Cancel your subscription? Online booking stays on until the end of the period you&apos;ve paid for. Your calendar and history stay here.</p>{error && <Notice kind="error">{error}</Notice>}<div className="flex gap-3"><Button kind="danger" busy={busy} onClick={() => run(async () => { await request("/api/billing", "DELETE"); setMode(null); router.refresh(); })}>Cancel subscription</Button><Button kind="secondary" onClick={() => setMode(null)}>Keep it</Button></div></div>
      ) : <div><Button kind="quiet" onClick={() => setMode("cancel")}>Cancel subscription</Button></div>)}
    </div>
  );
}
