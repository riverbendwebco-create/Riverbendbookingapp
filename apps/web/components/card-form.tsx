"use client";
import { useEffect, useRef, useState } from "react";
import { useAction } from "@/lib/client/use-action";
import { RequestError } from "@/lib/client/request";
import { Button, Notice } from "./ui";

interface SquareCard {
  attach(target: HTMLElement): Promise<void>;
  destroy(): Promise<void>;
  tokenize(details: object): Promise<{ status: string; token?: string; errors?: { message: string }[] }>;
}
declare global {
  interface Window {
    Square?: { payments(appId: string, locationId: string): { card(): Promise<SquareCard> } };
  }
}

const SCRIPT = "https://sandbox.web.squarecdn.com/v1/square.js";
let loading: Promise<void> | undefined;
function loadSquare(): Promise<void> {
  if (window.Square) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject(new Error("Square did not load"));
    };
    document.head.append(script);
  });
  return loading;
}

export interface CardFormProps {
  applicationId: string;
  locationId: string;
  label: string;
  /** Leave out to save a card without charging it now. */
  amountCents?: number;
  contact: { name: string; email?: string | null };
  submit: (input: { sourceId: string; attemptId: string }) => Promise<void>;
}

/** Square's own card fields. Card numbers go straight to Square and never reach Rivbend. */
export function CardForm({ applicationId, locationId, label, amountCents, contact, submit }: CardFormProps) {
  const box = useRef<HTMLDivElement>(null);
  const card = useRef<SquareCard | null>(null);
  const attempt = useRef<{ sourceId: string; attemptId: string } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const { busy, error, run } = useAction();

  useEffect(() => {
    let gone = false;
    let made: SquareCard | undefined;
    (async () => {
      await loadSquare();
      if (gone) return;
      made = await window.Square!.payments(applicationId, locationId).card();
      if (gone || !box.current) return void made.destroy();
      await made.attach(box.current);
      card.current = made;
      if (!gone) setState("ready");
    })().catch((e) => {
      console.error(e);
      if (!gone) setState("failed");
    });
    return () => {
      gone = true;
      card.current = null;
      made?.destroy().catch(() => {});
    };
  }, [applicationId, locationId]);

  const pay = () =>
    run(async () => {
      // After an unclear result, send the very same attempt again so the card is never charged twice.
      if (!attempt.current) {
        const [givenName, ...rest] = contact.name.split(" ");
        const result = await card.current!.tokenize({
          ...(amountCents ? { amount: (amountCents / 100).toFixed(2), currencyCode: "USD", intent: "CHARGE" } : { intent: "STORE" }),
          customerInitiated: true,
          sellerKeyedIn: false,
          billingContact: { givenName, familyName: rest.join(" "), ...(contact.email ? { email: contact.email } : {}), countryCode: "US" },
        });
        if (result.status !== "OK" || !result.token) throw new RequestError(result.errors?.[0]?.message ?? "Please check the card details.", "card");
        attempt.current = { sourceId: result.token, attemptId: crypto.randomUUID() };
      }
      try {
        await submit(attempt.current);
      } catch (e) {
        const unclear = e instanceof RequestError && ["offline", "server_error", "unknown", "payment_processing"].includes(e.code);
        if (!unclear) attempt.current = null;
        throw e;
      }
    });

  if (state === "failed") return <Notice kind="error">The card form didn&apos;t load. Refresh the page, or turn off any ad blocker for this site.</Notice>;
  return (
    <div>
      <div ref={box} className="min-h-24" />
      {state === "loading" && <p className="text-muted">Loading the secure card form…</p>}
      {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}
      <Button className="w-full" busy={busy} disabled={state !== "ready"} onClick={pay}>{label}</Button>
      <p className="mt-3 text-sm text-muted">Payments are handled by Square. Rivbend never sees your card number.</p>
    </div>
  );
}
