"use client";
import { formatMoney } from "@rivbend/shared";
import { useEffect, useState } from "react";
import { CardForm, type CardFormProps } from "@/components/card-form";
import { Notice } from "@/components/ui";
import { request } from "@/lib/client/request";

type Props = Pick<CardFormProps, "applicationId" | "locationId" | "contact"> & { token: string; holdUntil: string; amountCents: number };

export function PayForm({ token, holdUntil, amountCents, ...card }: Props) {
  const [left, setLeft] = useState<number | null>(null);
  const [manage, setManage] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.floor((Date.parse(holdUntil) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [holdUntil]);

  if (manage) {
    return (
      <Notice kind="ok">
        <strong>Paid. You&apos;re booked.</strong> We sent the details to your email.{" "}
        <a href={manage} target="_blank" rel="noopener" className="font-semibold underline">View booking</a>
      </Notice>
    );
  }
  return (
    <>
      <p className="mb-4 rounded-lg bg-shallow px-4 py-3">
        {left === 0 ? "The time to pay has run out. Please book again." : <>Your slot is held for <strong className="tabular-nums">{left === null ? "15:00" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</strong>.</>}
      </p>
      <CardForm
        {...card}
        amountCents={amountCents}
        label={`Pay ${formatMoney(amountCents)}`}
        submit={async (input) => {
          const { manageUrl } = await request<{ manageUrl: string }>(`/api/pay/${token}`, "POST", input);
          setManage(manageUrl);
        }}
      />
    </>
  );
}
