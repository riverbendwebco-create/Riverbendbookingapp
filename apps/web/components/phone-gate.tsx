"use client";
import { formatPhone, toE164 } from "@rivbend/shared";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/client/request";
import { useAction } from "@/lib/client/use-action";
import { BigButton, Problem, TextButton } from "./app-ui";

const FIELD = "min-h-16 w-full rounded-2xl border border-(--edge) bg-(--surface) px-5 font-semibold text-(--fg) placeholder:text-(--off)";

/** Phone number, then the texted code. The page behind it reloads once they're in. */
export function PhoneGate({ title }: { title: string }) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [testCode, setTestCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const [done, setDone] = useState(false);
  const codeBox = useRef<HTMLInputElement>(null);
  const { busy, error, setError, run } = useAction();
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  useEffect(() => {
    if (sentTo) codeBox.current?.focus();
  }, [sentTo]);

  const send = () => run(async () => {
    const number = toE164(phone);
    if (!number) return setError("Enter your full phone number, with area code.");
    const result = await request<{ testCode?: string }>("/api/auth/phone", "POST", { phone: number });
    setTestCode(result.testCode ?? null);
    setCode("");
    setSentTo(number);
    setWait(30);
  });
  const check = (typed: string) => run(async () => {
    try {
      await request("/api/auth/phone/verify", "POST", { phone: sentTo, code: typed });
      setDone(true);
      router.refresh();
    } catch (e) {
      setCode("");
      codeBox.current?.focus();
      throw e;
    }
  });
  const type = (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    setError(null);
    if (digits.length === 6) void check(digits);
  };

  if (!sentTo) {
    return (
      <form className="app-in" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <h1 className="text-balance text-4xl font-bold leading-[1.05] tracking-tight">{title}</h1>
        <label htmlFor="phone" className="mb-2 mt-8 block font-semibold">Your phone number</label>
        <input id="phone" type="tel" inputMode="tel" autoComplete="tel" autoFocus value={phone} placeholder="(563) 555-0142"
          onChange={(e) => { const atEnd = e.target.selectionStart === e.target.value.length; setPhone(atEnd ? formatPhone(e.target.value) : e.target.value); setError(null); }}
          className={`${FIELD} text-2xl`} />
        <div className="mt-4 space-y-4">
          {error && <Problem>{error}</Problem>}
          <BigButton type="submit" busy={busy}>Text me a code</BigButton>
          <p className="text-sm text-(--soft)">No password needed. We&apos;ll send one text with a 6-digit code. Message and data rates may apply.</p>
        </div>
      </form>
    );
  }
  return (
    <div className="app-in">
      <h1 className="text-4xl font-bold leading-[1.05] tracking-tight">Enter your code</h1>
      <p className="mt-3 text-lg text-(--soft)">{testCode ? "For" : "We texted it to"} {formatPhone(sentTo)}</p>
      {testCode && (
        <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-dashed border-(--accent) px-5 py-3">
          <p><span className="block text-sm text-(--soft)">Test site: texts are off</span><span className="text-xl font-bold tracking-widest">{testCode}</span></p>
          <TextButton disabled={busy || done} onClick={() => type(testCode)}>Use this code</TextButton>
        </div>
      )}
      <label htmlFor="code" className="sr-only">6-digit code</label>
      <input ref={codeBox} id="code" inputMode="numeric" autoComplete="one-time-code" value={code} readOnly={busy || done} onChange={(e) => type(e.target.value)} placeholder="000000" className={`${FIELD} mt-6 text-center text-4xl tracking-[0.3em]`} />
      <div className="mt-4 space-y-3" aria-live="polite">
        {error && <Problem>{error}</Problem>}
        {(busy || done) && <p className="text-center text-(--soft)">Checking…</p>}
        <div className="flex flex-wrap justify-between gap-x-6">
          <TextButton onClick={() => { setSentTo(null); setError(null); }}>Change number</TextButton>
          <TextButton disabled={wait > 0 || busy} onClick={send}>{wait > 0 ? `New code in ${wait}s` : "Send a new code"}</TextButton>
        </div>
      </div>
    </div>
  );
}
