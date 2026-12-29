import { formatMoney, formatTime, formatWhen } from "@rivbend/shared";
import type { Appointment, schema } from "@rivbend/db";
import { config } from "./config";
import { AppError } from "./errors";
import { buildIcs } from "./ics";

export interface BookingDetails {
  appointment: Appointment;
  tenant: typeof schema.tenants.$inferSelect;
  staff: typeof schema.staffMembers.$inferSelect;
  service: typeof schema.services.$inferSelect;
  manageUrl: string;
}

export interface Notifier {
  /** `team` is null when the business made the booking itself and needs no alert. */
  confirmed(d: BookingDetails, team: string[] | null, customerTokens: string[]): Promise<void>;
  canceled(d: BookingDetails, by: "customer" | "business", refundedCents: number, tokens: string[]): Promise<void>;
  reminder(d: BookingDetails, hours: 24 | 2, tokens: string[]): Promise<void>;
  email(message: Email): Promise<void>;
  text(to: string, body: string): Promise<void>;
}

export interface Email {
  to: string;
  subject: string;
  lines: string[];
  button?: { label: string; url: string };
  ics?: string;
}
interface Push {
  title: string;
  body: string;
  data?: Record<string, string>;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderEmail({ lines, button }: Email): { html: string; text: string } {
  const paragraphs = lines.map((l) => `<p style="margin:0 0 12px">${escapeHtml(l)}</p>`).join("");
  const link = button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(button.url)}" style="background:#1f4e5f;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${escapeHtml(button.label)}</a></p>`
    : "";
  return {
    html: `<div style="font:16px/1.5 system-ui,sans-serif;color:#1c2b30;max-width:520px">${paragraphs}${link}</div>`,
    text: [...lines, ...(button ? [`${button.label}: ${button.url}`] : [])].join("\n\n"),
  };
}

async function sendEmail(email: Email): Promise<void> {
  const { html, text } = renderEmail(email);
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    // Email text holds private links, so print it only on a developer's own machine.
    console.log(process.env.APP_ENV === "development" ? `\n[email to ${email.to}] ${email.subject}\n${text}\n` : "Email skipped: RESEND_API_KEY is not set.");
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [email.to],
      subject: email.subject,
      html,
      text,
      ...(email.ics ? { attachments: [{ filename: "booking.ics", content: Buffer.from(email.ics).toString("base64") }] } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

async function sendPush(tokens: string[], push: Push): Promise<void> {
  const valid = tokens.filter((t) => /^Expo(nent)?PushToken\[.+\]$/.test(t));
  if (valid.length === 0) return;
  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
    },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify(valid.map((to) => ({ to, sound: "default", ...push }))),
  });
  if (!res.ok) throw new Error(`Expo push answered ${res.status}`);
}

/**
 * Only sign-in codes are texted, because every text costs money. Confirmations
 * and reminders go by email and app notification.
 */
async function sendText(to: string, body: string): Promise<void> {
  const { accountSid, authToken, from } = config.texting;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}` },
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({ To: to, From: from, Body: body }),
  });
  if (res.ok) return;
  // Twilio's message can repeat the phone number, so log only its code.
  const problem = (await res.json().catch(() => null)) as { code?: number } | null;
  console.error(`Twilio answered ${res.status}, code ${problem?.code}`);
  throw new AppError(502, "We couldn't text that number. Check it and try again.", "text_failed");
}

/** One failed channel must not stop the others. */
async function all(...tasks: Promise<void>[]): Promise<void> {
  for (const result of await Promise.allSettled(tasks)) {
    if (result.status === "rejected") console.error("Notification failed:", result.reason);
  }
}

export function createNotifier(
  send: { email: typeof sendEmail; push: typeof sendPush; text: typeof sendText } = { email: sendEmail, push: sendPush, text: sendText },
): Notifier {
  const when = (d: BookingDetails) => formatWhen(d.appointment.startDatetime, d.tenant.timezone);
  const what = (d: BookingDetails) => `${d.service.name} with ${d.staff.displayName}`;
  const place = (t: BookingDetails["tenant"]) => [t.address, t.city, [t.state, t.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const data = (d: BookingDetails) => ({ appointmentId: d.appointment.id });
  const toCustomer = (d: BookingDetails, email: Omit<Email, "to">) =>
    d.appointment.customerEmail ? send.email({ to: d.appointment.customerEmail, ...email }) : Promise.resolve();
  const toShop = (d: BookingDetails, email: Omit<Email, "to">) =>
    d.tenant.email ? send.email({ to: d.tenant.email, ...email }) : Promise.resolve();

  return {
    email: send.email,
    text: send.text,
    async confirmed(d, team, customerTokens) {
      const { appointment: a, tenant: t } = d;
      const paid = a.depositPaidCents > 0;
      const balance = a.priceCents - a.depositPaidCents;
      await all(
        toCustomer(d, {
          subject: `Booked: ${d.service.name} at ${t.businessName}`,
          lines: [
            `Hi ${a.customerName}, you're booked at ${t.businessName}.`,
            `${what(d)}, ${when(d)}`,
            ...(place(t) ? [place(t)] : []),
            paid ? `Paid online: ${formatMoney(a.depositPaidCents)}. ${balance > 0 ? `Due at the appointment: ${formatMoney(balance)}.` : ""}`.trim() : `Due at the appointment: ${formatMoney(a.priceCents)}.`,
          ],
          button: { label: "View or cancel booking", url: d.manageUrl },
          ics: buildIcs(d, place(t)),
        }),
        ...(team
          ? [
              send.push(team, { title: "New booking", body: `${a.customerName}: ${what(d)}, ${when(d)}`, data: data(d) }),
              toShop(d, {
                subject: `New booking: ${a.customerName}, ${when(d)}`,
                lines: [
                  `${a.customerName} booked ${what(d)}, ${when(d)}.`,
                  [a.customerPhone, a.customerEmail].filter(Boolean).join(", "),
                  ...(a.notes ? [`Note: ${a.notes}`] : []),
                  ...(paid ? [`Paid online: ${formatMoney(a.depositPaidCents)}`] : []),
                ],
              }),
            ]
          : []),
        send.push(customerTokens, { title: "You're booked", body: `${what(d)}, ${when(d)}`, data: data(d) }),
      );
    },
    async canceled(d, by, refundedCents, tokens) {
      const refund = refundedCents > 0 ? [`${formatMoney(refundedCents)} is being refunded to the card used.`] : [];
      const push = { title: "Booking canceled", body: `${what(d)}, ${when(d)}`, data: data(d) };
      await all(
        toCustomer(d, {
          subject: `Canceled: ${d.service.name} at ${d.tenant.businessName}`,
          lines: [
            by === "business" ? `${d.tenant.businessName} canceled your booking.` : "Your booking is canceled.",
            `${what(d)}, ${when(d)}`,
            ...refund,
          ],
        }),
        ...(by === "customer"
          ? [toShop(d, { subject: `Canceled: ${d.appointment.customerName}, ${when(d)}`, lines: [`${d.appointment.customerName} canceled ${what(d)}, ${when(d)}.`, ...refund] })]
          : []),
        send.push(tokens, by === "customer" ? { ...push, body: `${d.appointment.customerName}: ${push.body}` } : push),
      );
    },
    async reminder(d, hours, tokens) {
      const title = hours === 24 ? "Reminder: your booking is coming up" : `See you at ${formatTime(d.appointment.startDatetime, d.tenant.timezone)}`;
      await all(
        toCustomer(d, {
          subject: `Reminder: ${d.service.name} at ${d.tenant.businessName}, ${when(d)}`,
          lines: [`${what(d)}, ${when(d)}`, ...(place(d.tenant) ? [place(d.tenant)] : [])],
          button: { label: "View booking", url: d.manageUrl },
        }),
        send.push(tokens, { title, body: `${what(d)} at ${d.tenant.businessName}`, data: data(d) }),
      );
    },
  };
}
