import Link from "next/link";

/** Made from brand/logo-original.png by brand/make-icons.py. The white one is for black backgrounds. */
export function Mark({ light = false }: { light?: boolean }) {
  return <img src={light ? "/logo-white.png" : "/logo-black.png"} alt="" width={32} height={32} className="size-8 object-contain" />;
}
/** Pass href={null} on pages the phone app opens, which must not lead to our pricing. */
export function Brand({ href = "/", light = false }: { href?: string | null; light?: boolean }) {
  if (href === null) return <span className="inline-flex items-center gap-2 text-xl font-bold tracking-tight"><Mark /> Rivbend</span>;
  return (
    <Link href={href} className={`inline-flex min-h-11 items-center gap-2 text-xl font-bold tracking-tight ${light ? "text-white" : "text-ink"}`}>
      <Mark light={light} /> Rivbend
    </Link>
  );
}
