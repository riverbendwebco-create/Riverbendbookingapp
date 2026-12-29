import Link from "next/link";

/** The bend: a river turning through the letter R's bowl. */
export function Mark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#12395b" />
      <path d="M9 26V6h7.5a6 6 0 0 1 0 12H13l9.5 8" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16.5" cy="12" r="2" fill="#f4c145" />
    </svg>
  );
}
/** Pass href={null} on pages the phone app opens, which must not lead to our pricing. */
export function Brand({ href = "/", light = false }: { href?: string | null; light?: boolean }) {
  if (href === null) return <span className="inline-flex items-center gap-2 text-xl font-bold tracking-tight"><Mark /> Rivbend</span>;
  return (
    <Link href={href} className={`inline-flex min-h-11 items-center gap-2 text-xl font-bold tracking-tight ${light ? "text-white" : "text-ink"}`}>
      <Mark /> Rivbend
    </Link>
  );
}
