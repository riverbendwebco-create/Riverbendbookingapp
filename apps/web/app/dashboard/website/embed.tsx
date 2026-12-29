"use client";
import { textOn } from "@rivbend/shared";
import { useState } from "react";
import { Button, Input, Select } from "@/components/ui";

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function EmbedBuilder({ origin, slug, color: initial, name }: { origin: string; slug: string; color: string; name: string }) {
  const [label, setLabel] = useState("Book now");
  const [color, setColor] = useState(initial);
  const [side, setSide] = useState("right");
  const link = `${origin}/book/${slug}`;
  const button = `<script src="${origin}/embed.js" data-business="${slug}" data-label="${attr(label)}" data-color="${color}" data-side="${side}" async></script>`;
  const frame = `<iframe src="${link}?embed=1" title="Book at ${attr(name)}" style="width:100%;height:900px;border:0" allow="payment"></iframe>`;
  return (
    <div className="space-y-12">
      <Snippet title="Your booking link" text={link}>Put this in your social profiles, texts and Google listing.</Snippet>
      <section className="grid gap-8 lg:grid-cols-2">
        <div>
          <Snippet title="Floating button" text={button}>Paste this just before the closing body tag. The button stays in the corner of every page that has it.</Snippet>
          <div className="mt-5 grid grid-cols-[1fr_auto] gap-4 sm:grid-cols-[1fr_auto_auto]">
            <Input label="Button text" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} />
            <label className="font-semibold">Color<input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="mt-1 block h-11 w-20 rounded-lg border border-[#8497a5] p-1" /></label>
            <Select label="Corner" value={side} onChange={(e) => setSide(e.target.value)}><option value="right">Right</option><option value="left">Left</option></Select>
          </div>
        </div>
        <div aria-hidden="true" className="relative min-h-72 overflow-hidden rounded-xl bg-shallow">
          <div className="flex gap-2 bg-line px-4 py-3"><i className="size-3 rounded-full bg-white" /><i className="size-3 rounded-full bg-white" /><i className="size-3 rounded-full bg-white" /></div>
          <div className="space-y-3 p-6"><div className="h-8 w-1/2 rounded bg-white" /><div className="h-4 w-5/6 rounded bg-white" /><div className="h-4 w-2/3 rounded bg-white" /></div>
          <span className="absolute bottom-5 flex min-h-13 items-center rounded-full px-6 font-semibold shadow-lg" style={{ background: color, color: textOn(color), [side]: 20 }}>{label || "Book now"}</span>
        </div>
      </section>
      <Snippet title="Booking form in a page" text={frame}>Paste this where you want the full booking form to appear, such as a Book Online page.</Snippet>
    </div>
  );
}

function Snippet({ title, text, children }: { title: string; text: string; children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section>
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mb-3 mt-1 text-muted">{children}</p>
      <pre className="whitespace-pre-wrap rounded-lg bg-river-deep p-4 text-sm text-white [overflow-wrap:anywhere]"><code>{text}</code></pre>
      <Button kind="secondary" className="mt-3" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? "Copied" : "Copy"}</Button>
    </section>
  );
}
