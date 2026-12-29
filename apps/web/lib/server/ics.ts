import type { BookingDetails } from "./notify";

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const escapeText = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Calendar files limit lines to 75 bytes. Longer ones continue after a space. */
function fold(line: string): string {
  const out: string[] = [];
  let current = "";
  for (const char of line) {
    if (Buffer.byteLength(current + char) > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = "";
    }
    current += char;
  }
  return [...out, current].join("\r\n ");
}

export function buildIcs({ appointment: a, tenant, staff, service, manageUrl }: BookingDetails, location: string): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Rivbend//Booking//EN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${a.id}@rivbend`,
    `DTSTAMP:${stamp(a.createdAt)}`,
    `DTSTART:${stamp(a.startDatetime)}`,
    `DTEND:${stamp(a.endDatetime)}`,
    `SUMMARY:${escapeText(`${service.name} at ${tenant.businessName}`)}`,
    `DESCRIPTION:${escapeText(`With ${staff.displayName}. View or cancel: ${manageUrl}`)}`,
    ...(location ? [`LOCATION:${escapeText(location)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
