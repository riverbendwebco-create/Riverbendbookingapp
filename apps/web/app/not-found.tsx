import { AuthShell } from "@/components/auth-shell";
import { LinkButton } from "@/components/ui";
export default function NotFound() {
  return <AuthShell title="We can't find that page"><p className="mb-5">The link may be old or mistyped. If it&apos;s a booking page, ask the business for its current link.</p><LinkButton href="/">Go to Rivbend</LinkButton></AuthShell>;
}
