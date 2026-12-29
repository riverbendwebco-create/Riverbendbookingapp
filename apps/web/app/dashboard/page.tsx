import { utcToLocal } from "@rivbend/shared";
import { dashboard } from "@/lib/server/businesses";
import { requireMember } from "@/lib/server/guard";
import { live } from "@/lib/server/live";
import { Calendar } from "./calendar";

export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const member = await requireMember();
  const s = live();
  const data = await dashboard(s.db, member.tenantId, s.trialDays, s.now());
  const { date } = await searchParams;
  const today = utcToLocal(s.now(), data.business.timezone).date;
  const staff = member.role === "staff" ? data.staff.filter((p) => p.id === member.staffId) : data.staff;
  return <Calendar timezone={data.business.timezone} today={today} initialDate={date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today} staff={staff} services={data.services} timeOff={data.timeOff} open={data.business.bookingOpen} owner={member.role === "owner"} />;
}
