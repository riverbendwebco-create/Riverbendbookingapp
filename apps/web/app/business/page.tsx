import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { HeroDemo } from "@/components/hero-demo";
import { LinkButton } from "@/components/ui";
import { config } from "@/lib/server/config";
import { currentUser } from "@/lib/server/session";

const INCLUDED: [string, string][] = [
  ["Everyone on your team", "Give each person their own hours, prices and services. Customers pick who they want, or take the first opening."],
  ["No double bookings", "Two people can tap the same time at the same moment. Only one of them gets it."],
  ["Deposits to your Square", "Take a deposit or full payment when people book. The money goes straight to your own Square account."],
  ["Reminders", "Customers hear from you a day ahead and again two hours before, by email and in the app."],
  ["Works on your website", "Paste one line of code to add a Book Now button, or share your booking link anywhere."],
  ["Run it from your phone", "See the day, add a walk-in and change your hours from the Rivbend app."],
];
const QUESTIONS: [string, string][] = [
  ["Does Rivbend take a cut of my payments?", "No. You pay $25 a month. Square charges its usual card processing fees on payments you take."],
  ["Do I need Square?", "Only if you want customers to pay online. Without it, they book and pay you in person."],
  ["Does it cost more to add staff?", "No. The price is the same for one person or twenty."],
  ["What happens when I cancel?", "Online booking stays on until the end of the month you've paid for, then it turns off."],
];

export const metadata: Metadata = { title: { absolute: "Rivbend: online booking for local businesses" } };

export default async function Home() {
  const work = Boolean((await currentUser())?.email);
  const trial = config.trialDays > 0 ? `Free for ${config.trialDays} days, then $25 a month` : "$25 a month";
  return (
    <>
      <div className="relative overflow-hidden bg-river text-white">
        {/* The river: three bands bending behind the page, light from the upper right. */}
        <svg aria-hidden="true" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
          <rect width="1440" height="900" fill="#12395b" />
          <path d="M1440 90C1130 60 1010 230 1090 400s40 330-330 330S230 640 0 760v140h1440z" fill="#0b2840" />
          <path d="M1440 170c-250-10-300 100-240 250s10 390-420 390S260 730 0 830v70h1440z" fill="#2f76ad" />
          <path d="M1440 260c-150-10-170 80-120 190s-20 400-500 420S250 820 0 880v20h1440z" fill="#5a9bcb" />
        </svg>
        <div className="relative">
          <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
            <Brand light href="/business" />
            <LinkButton kind="quiet" className="text-white hover:text-white" href={work ? "/dashboard" : "/login"}>{work ? "Your dashboard" : "Owner login"}</LinkButton>
          </header>
          <main className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-20 pt-10 lg:grid-cols-[1.1fr_1fr] lg:pb-28 lg:pt-16">
            <div>
              <h1 className="max-w-xl text-balance text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">Online booking for the shops that keep a town running</h1>
              <p className="mt-5 max-w-lg text-lg">Customers choose a service, a person and a time. You get a full calendar without answering the phone mid-haircut.</p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <LinkButton kind="accent" href={work ? "/onboarding" : "/signup"} className="min-h-13 px-6 text-lg">Start your booking page</LinkButton>
                <span className="font-semibold">{trial}</span>
              </div>
            </div>
            <HeroDemo />
          </main>
        </div>
      </div>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="max-w-xl text-3xl font-bold tracking-tight">Everything is included, for your whole team</h2>
        <dl className="mt-10 grid gap-x-12 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {INCLUDED.map(([title, text]) => <div key={title}><dt className="text-xl font-bold">{title}</dt><dd className="mt-2 text-muted">{text}</dd></div>)}
        </dl>
      </section>

      <section className="bg-sand">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-16 md:grid-cols-[auto_1fr_auto]">
          <p className="text-7xl font-bold tracking-tight">$25</p>
          <p className="max-w-md text-xl font-semibold">a month for one business. One plan, no per-person fees and no booking fees.</p>
          <LinkButton href={work ? "/onboarding" : "/signup"} className="min-h-13 px-6 text-lg">Get started</LinkButton>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 py-20">
        <h2 className="text-3xl font-bold tracking-tight">Questions owners ask</h2>
        <div className="mt-6 divide-y divide-line border-y border-line">
          {QUESTIONS.map(([q, a]) => (
            <details key={q} className="group py-1"><summary className="flex min-h-12 items-center justify-between gap-4 font-semibold">{q}<span aria-hidden="true" className="text-2xl group-open:rotate-45">+</span></summary><p className="pb-4 text-muted">{a}</p></details>
          ))}
        </div>
      </section>

      <footer className="bg-river-deep text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8">
          <p>Rivbend is made by Riverbend Web Co. in Dubuque, Iowa.</p>
          <nav className="flex gap-6"><a className="underline underline-offset-4" href="mailto:riverbendwebco@gmail.com">Contact</a><a className="underline underline-offset-4" href="/privacy">Privacy</a><a className="underline underline-offset-4" href="/delete-account">Delete account</a></nav>
        </div>
      </footer>
    </>
  );
}
