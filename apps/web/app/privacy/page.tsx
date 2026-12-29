import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy" };
const SECTIONS: [string, string[]][] = [
  ["What we collect", ["When you sign in as a customer: your phone number, so we can text you a sign-in code.", "When you book: your name, phone number, email if you give one, any note you add, and the booking itself.", "When you make a business account: your name, email and password. The password is stored only in scrambled form. If you use Sign in with Apple, Apple tells us your name and an email address.", "If you turn on notifications in the app: a code that lets us send alerts to your phone.", "If you run a business: your business details, team, services, hours and bookings."]],
  ["How we use it", ["To make and manage bookings, send confirmations and reminders, and help when something goes wrong.", "We don't sell your information, show ads, or track you across other apps and websites."]],
  ["Who sees it", ["The business you book with sees your booking and contact details. Other businesses don't.", "You pay the business directly, so we never ask customers for a card. Square handles the monthly payment from businesses, and Rivbend never sees or stores card numbers.", "Render hosts our servers and database, Twilio delivers sign-in texts, Resend delivers email, and Expo, Apple and Google deliver app notifications."]],
  ["Deleting your information", ["You can delete your account in the app or on this site at any time. We then remove your name, email, phone and notes from past bookings. The business keeps a record that a visit happened, without your details.", "If you booked without an account, email us and we'll remove your details."]],
];
export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <Brand href={null} />
      <h1 className="mb-4 mt-8 text-3xl font-bold tracking-tight">Privacy</h1>
      <Notice kind="warn">Draft for staging. Have a lawyer review it before launch.</Notice>
      {SECTIONS.map(([title, lines]) => <section key={title} className="mt-8"><h2 className="text-xl font-bold">{title}</h2>{lines.map((l) => <p key={l} className="mt-2">{l}</p>)}</section>)}
      <p className="mt-8">Questions? Email <a className="underline" href="mailto:riverbendwebco@gmail.com">riverbendwebco@gmail.com</a>. Rivbend is run by Riverbend Web Co., Dubuque, Iowa.</p>
    </main>
  );
}
