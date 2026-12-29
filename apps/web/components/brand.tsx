import Link from "next/link";

/** Made from brand/logo-original.png by brand/make-icons.py. Dark headers show the bare mark. */
export function Mark({ light = false }: { light?: boolean }) {
  return <img src={light ? "/logo-mark.png" : "/logo-tile.png"} alt="" width={36} height={36} className="size-9 object-contain" />;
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
