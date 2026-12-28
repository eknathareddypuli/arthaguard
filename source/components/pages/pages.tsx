"use client";
import { useState, type ReactNode } from "react";
import { PolicyChecker } from "@/components/dashboard/PolicyChecker";
import { ScamCheck } from "@/components/dashboard/ScamCheck";
import { Mark } from "@/components/dashboard/icons";
import { Field, Input, Select } from "@/components/ui/field";
import { fdAfterTax } from "@/lib/fd";
import { exampleInr, formatPct } from "@/lib/format";
import { DEFAULT_SETTINGS } from "@/lib/samplePortfolio";
import { DISCLAIMER, TAX_RULES } from "@/lib/taxRules";
import { TAX_SLABS } from "@/lib/types";

/** Pages with their own address, so a search can lead straight to one tool. Text is in the HTML before any script runs. */
export const PAGES = [
  {
    slug: "fd-after-tax", nav: "FD after tax", title: "FD after tax calculator: what you really keep",
    description: "See what a fixed deposit leaves you after your tax slab and inflation. Free, no login, for savers in India.",
    h1: "What does your FD leave after tax?", lead: "The bank shows one number. Tax and rising prices take their share of it.",
  },
  {
    slug: "lic-policy-return", nav: "LIC policy return", title: "LIC policy return calculator: the yearly return in your quote",
    description: "Turn the premium and maturity amount in an LIC or other policy quote into a yearly return, after tax. Free, no login.",
    h1: "What does your policy earn a year?", lead: "A large maturity amount can still be a small yearly return. Put in the figures from your quote.",
  },
  {
    slug: "scam-check", nav: "Scam check", title: "Investment scam check: seven warning signs and where to verify",
    description: "Check an investment offer for common warning signs, then verify it with SEBI, RBI and the 1930 cybercrime helpline.",
    h1: "Is this investment offer a scam?", lead: "Go through the signs before you pay. Then check the name with an official source.",
  },
] as const;
export type Slug = (typeof PAGES)[number]["slug"];

const num = (s: string) => Number(s.replace(/[₹,\s%]/g, ""));

function FdTool() {
  const [v, setV] = useState({ amount: "500000", rate: "7", years: "3", slab: "30", inflation: "6" });
  const [amount, rate, years, slab, inflation] = [v.amount, v.rate, v.years, v.slab, v.inflation].map(num);
  const problem = !(amount > 0 && amount <= 1e11) ? "Enter the amount you deposit." : !(rate > 0 && rate <= 20) ? "Enter a rate between 0 and 20%." : !(years > 0 && years <= 20) ? "Enter a term of up to 20 years." : !(inflation >= 0 && inflation <= 25) ? "Enter inflation between 0 and 25%." : null;
  const r = problem ? null : fdAfterTax({ amount, ratePct: rate, years, slabPct: slab, inflationPct: inflation });
  const box = (k: keyof typeof v, label: string, hint?: string) => <Field id={`fd-${k}`} label={label} hint={hint}>{(a) => <Input {...a} inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="grid content-start gap-4 sm:grid-cols-2">
        {box("amount", "Amount you deposit (₹)")}
        {box("rate", "Interest rate (% a year)")}
        {box("years", "Years")}
        <Field id="fd-slab" label="Your tax slab" hint="4% cess is added">{(a) => <Select {...a} value={v.slab} onChange={(e) => setV({ ...v, slab: e.target.value })}>{TAX_SLABS.map((s) => <option key={s} value={s}>{s}%</option>)}</Select>}</Field>
        {box("inflation", "Inflation (% a year)", "6% is an assumption. Change it to test")}
      </div>
      <div aria-live="polite" className="rounded-xl bg-muted p-5">
        {!r ? <p>{problem}</p> : (
          <>
            <p className="text-muted-foreground">Yearly return after tax</p>
            <p className="num mt-1 text-5xl font-semibold leading-none">{formatPct(r.postTaxPct, 2)}</p>
            <p className="num mt-2">{r.realPct < -0.005 ? `After inflation, you lose ${formatPct(-r.realPct, 2)} a year in what the money buys.` : `After inflation, ${formatPct(r.realPct, 2)} a year is left.`}</p>
            <dl className="num mt-5 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
              <dt>The bank pays you</dt><dd className="text-right font-medium">{exampleInr(amount + r.interest)}</dd>
              <dt>Interest in that</dt><dd className="text-right font-medium">{exampleInr(r.interest)}</dd>
              <dt>Tax on the interest</dt><dd className="text-right font-medium">{exampleInr(r.tax)}</dd>
              <dt>You keep</dt><dd className="text-right font-semibold">{exampleInr(r.kept)}</dd>
              <dt>What that buys, in today&apos;s money</dt><dd className="text-right font-semibold">{exampleInr(r.todayMoney)}</dd>
            </dl>
            {amount + r.interest > TAX_RULES.dicgcLimitInr && <p className="mt-4 rounded-lg bg-amber-100 p-3 text-sm text-amber-950">Deposit insurance covers ₹5 lakh per person at each bank, interest included. This deposit goes above that.</p>}
          </>
        )}
      </div>
    </div>
  );
}

const MORE: Record<Slug, readonly [string, ReactNode][]> = {
  "fd-after-tax": [
    ["How is FD interest taxed in India?", "All of it is added to your income and taxed at your slab, every year, even if the bank pays you only at the end. There is no separate lower rate for holding a deposit longer."],
    ["Is TDS the final tax?", "No. The bank may deduct 10% once your interest crosses a yearly limit. That is only an advance. In the 30% slab you owe the rest when you file, and in a lower slab you may get some back."],
    ["How does this page work it out?", "Interest is compounded every quarter, as most banks do. Tax is taken at your slab plus cess. Inflation then shows what the money would still buy."],
    ["What is not counted?", "A penalty for closing early, surcharge on high incomes, the 80C benefit of a five-year tax-saver deposit under the old regime, and the senior citizen deduction."],
  ],
  "lic-policy-return": [
    ["Why is the yearly return lower than it looks?", "You pay premiums over many years, and wait years more for the payout. ₹50,000 a year for 15 years that becomes ₹14 lakh after 20 years looks like almost double. As a yearly return it is far smaller."],
    ["Which figures should I copy?", "The yearly premium, how long you pay it, the maturity year and the maturity amount. A benefit illustration shows two cases, 4% and 8%. Try both. Neither is a promise."],
    ["Is the maturity amount tax-free?", "Often, but not always. It depends on when the policy began, how the premium compares with the sum assured, and the total premium you pay in a year. The result above says which rule applies."],
    ["Should I stop a policy I already have?", "This page cannot tell you that. Leaving early usually means a deduction and always ends the life cover. Ask the insurer for the surrender value in writing first."],
  ],
  "scam-check": [
    ["I have already paid. What now?", <>Call <a className="font-semibold underline underline-offset-4" href="tel:1930">1930</a> at once. The sooner the banks are told, the better the chance of stopping the money. Then file at the national cybercrime portal and tell your own bank.</>],
    ["They showed me a SEBI registration number.", "Numbers and certificates are easy to copy. Look the name up on SEBI's own site, and compare the phone number, website and payment details with what you were given."],
    ["My balance in their app is growing.", "A figure on a screen proves nothing. Many fake apps let you withdraw a little at first, so that you put in more."],
    ["Can a real adviser promise a return?", "Nobody can promise a return from shares, funds or tokens. A bank or post office deposit has a fixed rate, and its papers name the bank or the post office."],
  ],
};

export function ToolPage({ slug, today }: { slug: Slug; today: string }) {
  const page = PAGES.find((p) => p.slug === slug)!;
  return (
    <>
      <header data-theme="dark" className="bg-stage text-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6"><a href="../" className="flex items-center gap-2.5 rounded-lg" aria-label="ArthaGuard, home"><Mark /><span className="text-xl font-bold leading-none">ArthaGuard</span></a><a href="../#portfolio" className="font-medium underline underline-offset-4">Check a portfolio</a></div>
        <div className="mx-auto max-w-5xl px-4 pb-10 pt-8 sm:px-6 sm:pb-14 sm:pt-12"><h1 className="wide max-w-[18ch] text-4xl sm:text-6xl">{page.h1}</h1><p className="mt-4 max-w-[52ch] text-balance text-lg text-muted-foreground">{page.lead}</p></div>
        <div aria-hidden className="line" />
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <section aria-label={page.nav} className="rounded-2xl border bg-card p-5 shadow-lift sm:p-7">
          {slug === "fd-after-tax" ? <FdTool /> : slug === "lic-policy-return" ? <PolicyChecker settings={DEFAULT_SETTINGS} today={today} /> : <ScamCheck />}
        </section>
        <div className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">{MORE[slug].map(([q, a]) => <section key={q}><h2 className="text-xl font-semibold">{q}</h2><p className="mt-1.5 text-muted-foreground">{a}</p></section>)}</div>
        <p className="mt-8 text-sm text-muted-foreground">Tax rules for {TAX_RULES.taxYear}. Nothing you type here is saved or sent.</p>
        <nav aria-label="More tools" className="mt-10 border-t pt-6"><h2 className="font-semibold">More free tools</h2><ul className="mt-2 flex flex-wrap gap-x-8 gap-y-2">{PAGES.filter((p) => p.slug !== slug).map((p) => <li key={p.slug}><a href={`../${p.slug}/`} className="underline decoration-slate-400 underline-offset-4">{p.nav}</a></li>)}<li><a href="../" className="underline decoration-slate-400 underline-offset-4">Check a whole portfolio</a></li></ul></nav>
      </main>
      <footer className="border-t bg-card px-4 py-3 text-center text-xs leading-snug text-muted-foreground">{DISCLAIMER} <a href="../#privacy" className="font-semibold text-foreground underline underline-offset-2">Privacy</a></footer>
    </>
  );
}
