"use client";
import { ArrowLeft, ArrowRight, Lock } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useSeen } from "@/hooks/useMotion";
import { ASSET_TYPES } from "@/lib/catalog";
import { compareSwitch } from "@/lib/compare";
import { exampleInr, formatDate, formatPct } from "@/lib/format";
import { t } from "@/lib/i18n";
import { analyzePortfolio } from "@/lib/mathEngine";
import { MELT_KINDS } from "@/lib/melt";
import { getPrefs, LANGS } from "@/lib/prefs";
import { RATES } from "@/lib/rates";
import { createSamplePortfolio } from "@/lib/samplePortfolio";
import { TAX_RULES } from "@/lib/taxRules";
import type { PriceBook } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BankIcon, CryptoIcon, FundIcon, GoldIcon, InsuranceIcon, RetireIcon, SavingsIcon } from "../dashboard/icons";
import { RiskChecks } from "../dashboard/RiskChecks";
import { Timeline } from "../dashboard/Stories";
import { SwapRace } from "../dashboard/SwapRace";
import { MeltPanel } from "./Melt";

interface Props { prices: PriceBook; today: string; strip: ReactNode; onOwn(): void; onSample(): void }

/** A stop on the caution line, which runs down the left of every section. */
function Section({ title, lead, children, className }: { title: string; lead?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("relative py-12 sm:py-14 lg:pl-20", className)}>
      <span aria-hidden className="absolute left-[-5px] top-[4.1rem] hidden size-3 rounded-full border-2 border-caution bg-background lg:block" />
      <h2 className="wide max-w-3xl text-3xl sm:text-4xl">{title}</h2>
      {lead && <p className="mt-3 max-w-[58ch] text-lg text-muted-foreground">{lead}</p>}
      {children}
    </section>
  );
}

/* ---------- three truths ---------- */

const YEARS = 5;
const STILL_BUYS = 100 / 1.06 ** YEARS;

function Truth({ figure, title, body, children }: { figure: string; title: string; body: string; children: (seen: boolean) => ReactNode }) {
  const [ref, seen] = useSeen<HTMLLIElement>();
  return (
    <li ref={ref} className="grid items-center gap-x-10 gap-y-5 border-t py-8 first:border-t-0 sm:grid-cols-[13rem_1fr] lg:grid-cols-[15rem_1fr_20rem]">
      <p className="wide num text-6xl sm:text-7xl">{figure}</p>
      <div><h3 className="text-xl font-semibold">{title}</h3><p className="mt-1.5 max-w-[52ch] text-muted-foreground">{body}</p></div>
      <div aria-hidden className="sm:col-start-2 lg:col-start-3">{children(seen)}</div>
    </li>
  );
}
const slide = (on: boolean, i: number, to: string) => ({ transform: on ? to : "none", opacity: on ? 0.35 : 1, transition: `transform 0.42s ${i * 60}ms cubic-bezier(0.2,0.7,0.2,1), opacity 0.42s ${i * 60}ms` });

const Coins = ({ seen }: { seen: boolean }) => (
  <div className="flex gap-1.5">{Array.from({ length: 10 }, (_, i) => <span key={i} className={cn("size-6 rounded-full border-2", i < 7 ? "border-foreground bg-foreground" : "border-dashed border-input")} style={i < 7 ? undefined : slide(seen, i - 7, "translateY(18px)")} />)}</div>
);
const Basket = ({ seen }: { seen: boolean }) => (
  <div className="flex h-16 items-end gap-3">
    {[["Today", 100], [`In ${YEARS} years`, STILL_BUYS]].map(([l, v], i) => (
      <div key={l} className="flex-1"><div className="relative h-9 overflow-hidden rounded-md border border-dashed border-input"><span className="absolute inset-y-0 left-0 bg-foreground" style={{ width: i && !seen ? "100%" : `${v}%`, transition: "width 0.48s cubic-bezier(0.2,0.7,0.2,1)" }} /></div><p className="mt-1 text-sm text-muted-foreground">{l}</p></div>
    ))}
  </div>
);
const Years = ({ seen }: { seen: boolean }) => (
  <div className="flex items-center gap-1">
    {Array.from({ length: 15 }, (_, i) => <span key={i} className="h-6 flex-1 rounded-sm bg-foreground" style={{ opacity: seen ? 1 : 0.15, transition: `opacity 0.2s ${i * 18}ms` }} />)}
    <Lock className="ml-2 size-6 shrink-0" />
  </div>
);

/* ---------- product windows ---------- */

function Window({ title, body, turn, flip, children }: { title: string; body: string; turn: string; flip?: boolean; children: ReactNode }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  return (
    <div className={cn("grid items-center gap-x-14 gap-y-6", flip ? "lg:grid-cols-[1.35fr_1fr]" : "lg:grid-cols-[1fr_1.35fr]")}>
      <div className={cn(flip && "lg:order-2")}><h3 className="wide text-2xl">{title}</h3><p className="mt-2 max-w-[44ch] text-lg text-muted-foreground">{body}</p></div>
      <div ref={ref} className={cn("min-w-0", flip && "lg:order-1")}>
        <div inert aria-hidden data-seen={seen} className="window max-h-[27rem] overflow-hidden rounded-2xl" style={{ "--turn": turn, maskImage: "linear-gradient(#000 82%, transparent)" } as React.CSSProperties}>{children}</div>
      </div>
    </div>
  );
}

/* ---------- lists ---------- */

const COVERS: { name: string; more: string; Icon: typeof BankIcon }[] = [
  { name: "Bank deposits", more: "FD, RD and savings, with insurance per bank", Icon: BankIcon },
  { name: "Government schemes", more: "PPF, SCSS, Sukanya, NSC, KVP, MIS, RBI bonds", Icon: SavingsIcon },
  { name: "Mutual funds", more: "Any Indian fund, with its latest NAV", Icon: FundIcon },
  { name: "Crypto", more: "The 250 largest tokens, priced in rupees", Icon: CryptoIcon },
  { name: "LIC and insurance", more: "The real yearly return behind a policy", Icon: InsuranceIcon },
  { name: "Gold", more: "Coins and jewellery by weight, bonds and ETFs", Icon: GoldIcon },
  { name: "Retirement money", more: "EPF and NPS", Icon: RetireIcon },
  { name: "Shares", more: "One by one, or from your broker's file", Icon: FundIcon },
];
const STEPS = [
  ["Add what you own", "A deposit, a fund or a policy is enough to start. Rough figures are fine."],
  ["See what is left", "Every return after tax and inflation, with a caution wherever one is due."],
  ["Decide for yourself", "Test a swap, a bad year or another tax slab before you act."],
];
const TOOLS = [
  ["home-loan-prepayment", "How do I end my loan sooner?", "Years and rupees saved by each small change."],
  ["fd-after-tax", "What does my FD leave after tax?", "Your slab and inflation, taken off the bank's number."],
  ["lic-policy-return", "What does my LIC policy earn?", "The yearly return hidden in the quote."],
  ["scam-check", "Is this offer a scam?", "Seven warning signs, then the official places to verify."],
  ["gold-bill-check", "Is this gold bill right?", "Weight, making charge, GST and hallmarking, line by line."],
  ["no-cost-emi", "Is no-cost EMI really free?", "The lost discount and fees, as a yearly rate."],
  ["credit-card-cost", "What does the minimum payment cost?", "The months and the interest on a card balance."],
  ["rent-or-buy", "Rent or buy?", "How much home prices must rise for buying to come out ahead."],
  ["old-or-new-regime", "Old tax regime or new?", "Your tax both ways, and where they are level."],
  ["health-policy-check", "Will my health policy really pay?", "Ten questions that show its weak spots."],
  ["find-lost-money", "Is there money I forgot?", "Old deposits, shares, PF and policies, with the official searches."],
  ["fd-ladder", "How do I build an FD ladder?", "One sum, with part of it free every year."],
  ["break-fd", "Should this FD be broken?", "The penalty against the better rate."],
];
const EARN = [
  ["No commission", "No bank, fund, insurer or broker pays to be shown here. No link earns anything."],
  ["No sale of your data", "There is nothing to sell. Your amounts never leave your browser."],
  ["Who pays, then?", "The person who builds it. ArthaGuard is one of the free tools at EknathaLabs, and it costs little to run because there is no server."],
];
const QUESTIONS = [
  ["Is this investment advice?", "No. ArthaGuard explains risks and works out numbers. It never tells you what to buy or sell, and it is not a SEBI-registered Investment Adviser. For a decision that matters, speak to one."],
  ["Where do my holdings go?", "Your amounts stay in this browser, where every calculation runs. Only token names, fund codes and fund searches are sent, to fetch prices. If you clear your browser data, your holdings are gone, so export a copy."],
  ["How fresh are the prices?", "Token and gold prices refresh while the page is open. Fund NAVs come out once a day, so the latest one is from the last working day. Each value shows its own time, and turns amber when it is old."],
  ["Why are bank and LIC rates not live?", "No free live source exists for them. Bank rates are a dated table. For a policy, you type in the figures from your own quote."],
  ["Why are share prices not live?", "Exchanges charge a fee to show their prices, and this site is free. You type the price or import your broker's holdings file, and each price shows its date."],
  ["What does it leave out?", "Your income, health costs, and futures, options and intraday trading. The numbers are only as good as what you enter."],
];

export function Home({ prices, today, strip, onOwn, onSample }: Props) {
  const [kind, setKind] = useState(MELT_KINDS[0]);
  const [amount, setAmount] = useState(100_000);
  const [rate, setRate] = useState(MELT_KINDS[0].rate);
  const sample = useMemo(() => { const p = createSamplePortfolio(today); return { p, a: analyzePortfolio(p, prices, today) }; }, [today, prices]);
  const swap = { value: 655_000, stayPct: 4.9, movePct: 5.4, years: 8 };
  const race = compareSwitch({ ...swap, tax: 0, costPct: 1.8 });
  const english = getPrefs().lang === "en";
  const [privacy, sent] = useSeen<HTMLDivElement>();
  const start = (cls = "") => (
    <div className={cn("flex flex-wrap gap-3", cls)}>
      <Button className="h-12 px-6 text-base" onClick={onOwn}>{t("Check my portfolio")}</Button>
      <Button variant="outline" className="h-12 bg-transparent px-6 text-base" onClick={onSample}>{t("See a sample")}</Button>
    </div>
  );
  const sources: [string, ReactNode, string][] = [
    ["Tax rules", `Tax year ${TAX_RULES.taxYear}`, `Checked on ${formatDate(TAX_RULES.reviewedOn)}`],
    ["Mutual fund NAVs", "mfapi.in, from AMFI data", "Once a day, last working day"],
    ["Token prices", "CoinGecko", "Every 2 minutes"],
    ["Gold, before duty and GST", <a key="x" className="underline decoration-slate-400 underline-offset-4" href="https://xaus.com" target="_blank" rel="noreferrer">xaus.com</a>, "Every 10 minutes"],
    ["US dollar", "frankfurter.dev", "Once a day"],
    ["Government scheme rates", RATES.smallSavings.period, `Valid until ${formatDate(RATES.smallSavings.validUntil)}`],
    ["Bank FD rates", `${RATES.bankFd.banks.length} banks, collected by hand`, `As of ${formatDate(RATES.bankFd.asOf)}`],
  ];

  return (
    <main className="flex-1 overflow-x-clip">
      <div data-theme="dark" className="bg-stage text-foreground">
        <div className="stage-light">
          <div className="mx-auto grid max-w-7xl items-center gap-x-14 gap-y-10 px-4 pb-12 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-[1.02fr_1fr] lg:pb-20 lg:pt-16">
            <div className="min-w-0">
              <h1 className={cn("wide", english ? "text-[2.6rem] sm:text-6xl xl:text-7xl" : "text-4xl leading-[1.3] [overflow-wrap:anywhere] sm:text-5xl")}>
                {english ? <><span className="block">{kind.says} <span className="num whitespace-nowrap">{formatPct(rate, Number.isInteger(rate) ? 0 : 1)}.</span></span><span className="mt-2 block">What do you really keep?</span></> : t("See the risks in what you already own")}
              </h1>
              <p className="mt-6 max-w-[46ch] text-lg text-muted-foreground sm:text-xl">{t("Bank deposits, funds, crypto, LIC and gold in one place, after tax and inflation.")}</p>
              {start("mt-8")}
              <p className="mt-4 text-sm text-muted-foreground">{t("Free, with no login. Your holdings stay in this browser.")}</p>
            </div>
            <div className="min-w-0"><MeltPanel kind={kind} amount={amount} rate={rate} onKind={(k) => { setKind(k); setRate(k.rate); }} onAmount={setAmount} onRate={setRate} /></div>
          </div>
        </div>
        {strip}
        <div aria-hidden className="line" />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="relative">
          <span aria-hidden className="thread absolute inset-y-0 left-0 hidden lg:block" />

          <Section title="Three things take your return without asking">
            <ul className="mt-6">
              <Truth figure="30%" title="Tax takes its share every year" body="In the 30% slab, ₹3 of every ₹10 your deposit earns goes to tax. It is due each year, not only when the deposit ends.">{(s) => <Coins seen={s} />}</Truth>
              <Truth figure={`₹${Math.round(STILL_BUYS)}`} title={`What ₹100 still buys after ${YEARS} years`} body="With prices rising 6% a year. A balance can grow on paper while it buys less in the shop.">{(s) => <Basket seen={s} />}</Truth>
              <Truth figure="15 yrs" title="Some money cannot come back early" body="A PPF account runs for 15 years, with only part of it reachable from the seventh. It helps to know which money you can touch.">{(s) => <Years seen={s} />}</Truth>
            </ul>
          </Section>

          <Section title="See your money the way a careful friend would" lead="These are the real screens, filled with a sample portfolio.">
            <div className="mt-10 space-y-16 sm:space-y-20">
              <Window title="Risk Checks" body="Four lines that matter. When your money crosses one, you see it at once, with the reason." turn="-13deg"><RiskChecks analysis={sample.a} /></Window>
              <Window flip title="Swap Race" body="Leaving a deposit has a cost. See how many years a better rate needs to earn it back." turn="13deg">
                <div className="rounded-2xl border bg-card p-6 shadow-lift"><p className="text-sm text-muted-foreground">Time to earn back the cost of leaving</p><p className="num mt-1 text-3xl font-semibold">{race.breakEvenYears?.toFixed(1)} years</p><SwapRace value={swap.value} left={race.left} stayPct={swap.stayPct} movePct={swap.movePct} years={swap.years} breakEven={race.breakEvenYears} /></div>
              </Window>
              <Window title="Lock-in Timeline" body="When each part of your money becomes free, from today to the last policy." turn="-13deg"><Timeline holdings={sample.p.holdings} analysis={sample.a} today={today} /></Window>
            </div>
          </Section>

          <Section title="Everything you own, in one place" lead={`${ASSET_TYPES.length} kinds of investment to compare, from a savings account to a token.`}>
            <ul className="mt-8 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-4">
              {COVERS.map(({ name, more, Icon }) => <li key={name} className="flex gap-4 border-t py-5 lg:block"><Icon className="size-9 shrink-0" /><div className="lg:mt-3"><h3 className="text-lg font-semibold">{name}</h3><p className="text-muted-foreground">{more}</p></div></li>)}
            </ul>
          </Section>

          <Section title="How it works">
            <ol className="mt-8 grid gap-8 md:grid-cols-3">
              {STEPS.map(([h, b], i) => <li key={h} className="flex gap-4 md:block"><span className="wide num text-5xl text-caution">{i + 1}</span><div><h3 className="text-xl font-semibold md:mt-3">{h}</h3><p className="mt-1 max-w-[36ch] text-muted-foreground">{b}</p></div></li>)}
            </ol>
          </Section>

          <Section title="Built for how India saves">
            <div className="mt-8 grid gap-x-14 gap-y-10 lg:grid-cols-[1fr_1.1fr]">
              <div><p className="wide num text-5xl sm:text-6xl">{exampleInr(1234567)}</p><p className="mt-3 max-w-[40ch] text-lg text-muted-foreground">Lakhs and crores, not millions. Written the way your passbook writes it.</p>
                <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xl">{Object.entries(LANGS).map(([k, n]) => <li key={k} lang={k}>{n}</li>)}</ul></div>
              <dl className="divide-y border-y">
                {[["Your tax slab", "0% to 30%, plus the rules for equity, gold, policies and tokens"], ["₹5 lakh per bank", "Deposit insurance, added up across all your accounts at a bank"], ["PPF, SCSS, Sukanya", "Government schemes with their own lock-ins and limits"], ["30% and 1% TDS", "The crypto tax, with no set-off for losses"], ["LIC policies", "The yearly return, worked out from your own quote"]].map(([a, b]) => <div key={a} className="grid gap-x-6 py-3.5 sm:grid-cols-[12rem_1fr]"><dt className="font-semibold">{a}</dt><dd className="text-muted-foreground">{b}</dd></div>)}
              </dl>
            </div>
          </Section>

          <Section title="Your numbers stay with you" lead="The page asks for public prices and does the maths here. Your amounts never leave.">
            <div ref={privacy} className="mt-8 grid items-stretch gap-4 md:grid-cols-[1.5fr_12rem_1fr]" style={{ "--from": "-24px" } as React.CSSProperties}>
              <div className="rounded-3xl border-2 border-foreground p-6">
                <h3 className="font-semibold">Your browser</h3>
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">{["Every amount", "Your banks and policies", "Your tax slab", "Every result"].map((x) => <li key={x} className="flex items-center gap-2.5 rounded-xl bg-card px-4 py-3 shadow-lift"><Lock aria-hidden className="size-4 text-emerald-700" />{x}</li>)}</ul>
              </div>
              <div className="flex flex-col justify-center gap-5 text-center text-sm">
                <p style={sent ? { animation: "send 0.45s ease-out backwards" } : { opacity: 0 }}>Token and fund names<ArrowRight aria-hidden className="mx-auto mt-1 size-6 rotate-90 md:rotate-0" /></p>
                <p style={sent ? { animation: "send 0.45s 0.4s ease-out backwards", "--from": "24px" } as React.CSSProperties : { opacity: 0 }}><ArrowLeft aria-hidden className="mx-auto mb-1 size-6 rotate-90 md:rotate-0" />Public prices</p>
              </div>
              <div className="flex flex-col justify-center rounded-3xl border border-dashed border-input p-6"><h3 className="font-semibold">Price services</h3><p className="mt-2 text-muted-foreground">They see which prices were asked for and, like any website, your IP address. They never see an amount.</p></div>
            </div>
            <p className="mt-6 max-w-[70ch] text-muted-foreground">ArthaGuard never asks for a PAN, phone number or account number. GitHub and Cloudflare deliver this site, so they also see a visitor's IP address. <a href="#privacy" className="font-semibold text-foreground underline underline-offset-4">Read the privacy page</a></p>
          </Section>

          <Section title="Only have one question?" lead="These work on their own. Send the link to anyone.">
            <ul className="mt-8 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
              {TOOLS.map(([slug, h, b]) => <li key={slug} className="border-t py-5"><a href={`${slug}/`} className="group block"><h3 className="text-xl font-semibold underline decoration-slate-400 underline-offset-4 group-hover:decoration-current">{h}</h3><p className="mt-1.5 max-w-[36ch] text-muted-foreground">{b}</p></a></li>)}
            </ul>
          </Section>

          <Section title="What we promise">
            <ul className="wide mt-8 grid gap-x-14 gap-y-3 text-2xl sm:grid-cols-2 sm:text-3xl">
              {["No login.", "No adverts.", "Nothing to sell you.", "We never tell you what to buy."].map((x) => <li key={x}>{x}</li>)}
            </ul>
          </Section>

          <Section title="How we earn" lead="We do not. Ask any free money app this question, because someone is paying for it.">
            <dl className="mt-8 grid gap-x-14 gap-y-7 md:grid-cols-3">
              {EARN.map(([a, b]) => <div key={a} className="border-t pt-4"><dt className="text-xl font-semibold">{a}</dt><dd className="mt-1.5 max-w-[38ch] text-muted-foreground">{b}</dd></div>)}
            </dl>
          </Section>

          <Section title="Where the numbers come from" lead="Every source, with how often it changes.">
            <dl className="num mt-8 divide-y border-y">
              {sources.map(([a, b, c]) => <div key={a} className="grid gap-x-6 py-3.5 sm:grid-cols-[1fr_1.2fr_1fr]"><dt className="font-semibold">{a}</dt><dd>{b}</dd><dd className="text-muted-foreground">{c}</dd></div>)}
            </dl>
          </Section>

          <Section title="Questions people ask" className="pb-20">
            <div className="mt-6 divide-y border-y">
              {QUESTIONS.map(([q, a]) => <details key={q} className="group"><summary className="flex list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">{q}<span aria-hidden className="relative size-4 shrink-0"><span className="absolute left-0 top-[7px] h-0.5 w-4 bg-current" /><span className="absolute left-[7px] top-0 h-4 w-0.5 bg-current transition-transform group-open:scale-y-0" /></span></summary><p className="max-w-[70ch] pb-5 text-muted-foreground">{a}</p></details>)}
            </div>
          </Section>
        </div>
      </div>

      <div data-theme="dark" className="bg-stage text-foreground">
        <div aria-hidden className="line" />
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
          <h2 className="wide max-w-3xl text-4xl sm:text-5xl">Start with one thing you own</h2>
          <p className="mt-3 max-w-[50ch] text-lg text-muted-foreground">It takes a minute to see what tax and inflation leave you.</p>
          {start("mt-7")}
        </div>
      </div>
    </main>
  );
}
