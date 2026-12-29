"use client";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

const BUTTON = {
  primary: "bg-river text-white hover:bg-river-deep",
  accent: "bg-sand text-ink hover:brightness-95",
  secondary: "border border-line bg-white text-ink hover:bg-shallow",
  danger: "bg-danger text-white hover:brightness-90",
  quiet: "text-river underline underline-offset-4 hover:text-current",
};
const buttonClass = (kind: keyof typeof BUTTON, extra = "") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 font-semibold disabled:opacity-60 ${BUTTON[kind]} ${extra}`;

export function Button({ kind = "primary", busy, className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof BUTTON; busy?: boolean }) {
  return (
    <button type="button" {...props} disabled={props.disabled || busy} aria-busy={busy} className={buttonClass(kind, className)}>
      {busy ? "Working…" : children}
    </button>
  );
}
export function LinkButton({ kind = "primary", className, ...props }: ComponentProps<typeof Link> & { kind?: keyof typeof BUTTON }) {
  return <Link {...props} className={buttonClass(kind, className)} />;
}

const FIELD = "min-h-11 w-full rounded-lg border border-[#8497a5] bg-white px-3 py-2 text-base text-ink placeholder:text-muted";

function Labeled({ label, hint, id, children, className = "" }: { label: string; hint?: ReactNode; id: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}
type Extra = { label: string; hint?: ReactNode; wrapper?: string };
export function Input({ label, hint, wrapper, ...props }: InputHTMLAttributes<HTMLInputElement> & Extra) {
  const id = useId();
  return <Labeled {...{ label, hint, id }} className={wrapper}><input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} className={FIELD} /></Labeled>;
}
export function Textarea({ label, hint, wrapper, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & Extra) {
  const id = useId();
  return <Labeled {...{ label, hint, id }} className={wrapper}><textarea id={id} rows={3} {...props} className={FIELD} /></Labeled>;
}
export function Select({ label, hint, wrapper, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & Extra) {
  const id = useId();
  return <Labeled {...{ label, hint, id }} className={wrapper}><select id={id} {...props} className={FIELD}>{children}</select></Labeled>;
}
export function Checkbox({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; hint?: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-2">
      <input type="checkbox" {...props} className="mt-0.5 size-5 shrink-0 accent-river" />
      <span><span className="font-semibold">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
    </label>
  );
}

export function Notice({ kind = "info", children }: { kind?: "info" | "error" | "ok" | "warn"; children: ReactNode }) {
  const look = {
    info: "bg-shallow text-river-deep",
    error: "bg-[#fdecea] text-[#8a1c15]",
    ok: "bg-[#e3f4ec] text-[#0f4d36]",
    warn: "bg-[#fdf3d7] text-[#5c4300]",
  }[kind];
  return <div role={kind === "error" ? "alert" : "status"} className={`rounded-lg px-4 py-3 ${look}`}>{children}</div>;
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      className="m-auto max-h-[92dvh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-white p-0 text-ink"
    >
      <div className="p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={id} className="text-xl font-bold">{title}</h2>
          <button type="button" aria-label="Close" onClick={() => ref.current?.close()} className="-mr-2 -mt-2 grid size-11 place-items-center rounded-lg text-2xl leading-none hover:bg-shallow">×</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function PageTitle({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {children && <p className="mt-1 max-w-prose text-muted">{children}</p>}
      </div>
      {action}
    </div>
  );
}
