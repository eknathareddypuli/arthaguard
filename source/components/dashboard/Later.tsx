"use client";
import { Banknote, Flag, HandCoins, Sunset, CircleSlash } from "lucide-react";
import { useState } from "react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { formatInr, formatPct, formatDate } from "@/lib/format";
import { retirement } from "@/lib/money";
import { bucketPlan, LAST_YEAR, lifeLine, retiredIn, tenYearsOn, type LifeKind } from "@/lib/retire";
import { fromNow } from "@/lib/stories";
import type { Portfolio, PortfolioAnalysis } from "@/lib/types";
import { cn } from "@/lib/utils";
import { amount, show, useFigures } from "./figures";
import { MoneyLine } from "./Lines";

const ICON: Record<LifeKind, typeof Flag> = { goal: Flag, loan: HandCoins, money: Banknote, retire: Sunset, stop: CircleSlash };
export function LifeLine({ portfolio, analysis, today }: { portfolio: Portfolio; analysis: PortfolioAnalysis; today: string }) {
  const events = lifeLine(portfolio, analysis.holdings, today);
  const years = [...new Set(events.map((e) => e.on.slice(0, 4)))];
  return (
    <Card>
      <CardTitle>My Life on One Line</CardTitle>
      <CardDescription>Goals, loans ending, deposits maturing and the day you stop working, in the order they come.</CardDescription>
      {events.length === 0 ? <p className="mt-4 text-muted-foreground">Add a goal, a loan or a deposit with an end date, and it appears here.</p> : (
        <ol className="mt-6">
          <li className="flex gap-4 sm:gap-6"><span className="num w-12 shrink-0 text-right font-semibold">Now</span><span aria-hidden className="relative flex w-3 justify-center"><span className="absolute top-2 size-3 rounded-full bg-primary" /><span className="absolute bottom-0 top-2 w-0.5 bg-input" /></span><span className="pb-6 text-muted-foreground">{formatDate(today)}</span></li>
          {years.map((y, yi) => (
            <li key={y} className="flex gap-4 sm:gap-6">
              <span className="num w-12 shrink-0 text-right text-lg font-semibold leading-7">{y}</span>
              <span aria-hidden className="relative flex w-3 justify-center"><span className={cn("absolute top-0 w-0.5 bg-input", yi === years.length - 1 ? "h-3.5" : "bottom-0")} /><span className="absolute top-2 size-3 rounded-full border-2 border-foreground bg-card" /></span>
              <ul className="min-w-0 flex-1 space-y-3.5 pb-7">
                {events.filter((e) => e.on.startsWith(y)).map((e) => { const Icon = ICON[e.kind]; return (
                  <li key={e.id} className="flex gap-3"><Icon aria-hidden className={cn("mt-1 size-5 shrink-0", e.kind === "goal" || e.kind === "retire" ? "text-amber-700" : "text-muted-foreground")} />
                    <div className="num min-w-0"><p className={cn("break-words leading-7", e.kind === "goal" || e.kind === "retire" ? "text-lg font-semibold" : "font-medium")}>{e.title}</p><p className="text-sm text-muted-foreground">{formatDate(e.on)}, {fromNow(e.on, today).replace(/^I/, "i")}{e.amount !== null ? `. ${formatInr(e.amount)}, ${e.note}` : e.note ? `, ${e.note}` : ""}</p></div>
                  </li>); })}
              </ul>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-1 text-sm text-muted-foreground">Goal costs rise at {formatPct(portfolio.settings.inflationPct)} a year, your own setting. Loans end on today&apos;s EMI and rate.</p>
    </Card>
  );
}

const startMoney = (p: Portfolio) => (p.buckets?.money ?? (p.retirement ? Math.round(retirement(p.retirement, p.settings.inflationPct).atStart) : 0));
const startSpend = (p: Portfolio) => (p.buckets?.spend ?? (p.retirement ? Math.round(retirement(p.retirement, p.settings.inflationPct).spendThen) : p.monthlyExpenses ?? 0));

export function Buckets({ portfolio, onSave }: { portfolio: Portfolio; onSave(b: NonNullable<Portfolio["buckets"]>): void }) {
  const b = portfolio.buckets;
  const f = useFigures({ money: show(startMoney(portfolio)), spend: show(startSpend(portfolio)), first: String(b?.first ?? 3), second: String(b?.second ?? 7), g1: b ? String(b.g1) : "", g2: b ? String(b.g2) : "" }, { first: [0, 40], second: [0, 40], g1: [-20, 30], g2: [-20, 30] }, (n) => onSave(n));
  const infl = portfolio.settings.inflationPct;
  const r = f.ok && f.nums.money > 0 && f.nums.spend > 0 ? bucketPlan(f.nums, infl) : null;
  const rows = r ? [
    { name: `First ${f.nums.first} years`, what: "Spent first, so it stays where the value does not swing", v: r.one, color: "var(--bucket-bank)" },
    { name: `Next ${f.nums.second} years`, what: "Not touched until the first part is used up", v: r.two, color: "var(--bucket-insurance)" },
    { name: "After that", what: `Not touched for ${f.nums.first + f.nums.second} years`, v: Math.max(0, r.rest), color: "var(--bucket-fund)" },
  ] : [];
  return (
    <Card>
      <CardTitle>Retirement Buckets</CardTitle>
      <CardDescription>Splits the money by when it will be spent, so a bad year in shares does not touch next month&apos;s groceries.</CardDescription>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {f.box("money", "Money on the day you retire (₹)", portfolio.retirement && !b ? "From Retirement Check" : undefined)}{f.box("spend", "Monthly spending then, less any pension (₹)")}
        {f.box("first", "Years in the first part")}{f.box("second", "Years in the second part")}
        {f.box("g1", "First part grows a year by (%)", "Your own guess, after tax. Empty means 0")}{f.box("g2", "Second part grows a year by (%)", "Your own guess, after tax. Empty means 0")}
      </div>
      {!r ? <p className="mt-4 text-sm font-medium">Fill in the money and the monthly spending to see the split.</p> : (
        <div aria-live="polite" className="num mt-6">
          {r.rest < 0 ? <p className="rounded-xl bg-rose-100 p-4 font-medium text-rose-900">The first two parts alone need {formatInr(r.one + r.two)}. That is {formatInr(-r.rest)} more than the money.</p> : <div aria-hidden className="flex h-5 gap-0.5 overflow-hidden rounded-full">{rows.map((x) => <span key={x.name} style={{ width: `${(x.v / f.nums.money) * 100}%`, background: x.color }} />)}</div>}
          <ul className="mt-4 divide-y">{rows.map((x) => <li key={x.name} className="flex items-start justify-between gap-4 py-3"><span className="flex gap-3"><span aria-hidden className="mt-1.5 size-3 shrink-0 rounded-sm" style={{ background: x.color }} /><span><span className="block font-semibold">{x.name}</span><span className="block text-sm text-muted-foreground">{x.what}</span></span></span><span className="text-right font-semibold">{formatInr(x.v)}<span className="block text-sm font-normal text-muted-foreground">{formatPct((x.v / f.nums.money) * 100, 0)}</span></span></li>)}</ul>
          {r.rest > 0 && <p className="mt-2">If the last part only keeps up with prices, it pays for about <span className="font-semibold">{r.restYears.toFixed(1)} more years</span>.</p>}
        </div>
      )}
      <p className="mt-4 text-sm text-muted-foreground">Spending rises {formatPct(infl)} a year. Medical costs are not counted. What to keep in each part is yours to decide.</p>
    </Card>
  );
}

export function BadYear({ portfolio }: { portfolio: Portfolio }) {
  const [v, setV] = useState({ money: show(startMoney(portfolio)) || "10000000", spend: show(startSpend(portfolio)) || "40000", shares: "50", other: "6" });
  const [year, setYear] = useState<number | null>(null);
  const box = (k: keyof typeof v, label: string, hint?: string) => <Field id={`by-${k}`} label={label} hint={hint}>{(a) => <Input {...a} inputMode="decimal" autoComplete="off" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>;
  const [money, spend, sharesPct, otherPct] = [v.money, v.spend, v.shares, v.other].map(amount);
  const ok = money > 0 && spend > 0 && sharesPct >= 0 && sharesPct <= 100 && otherPct >= -10 && otherPct <= 20;
  const plan = { money, spend, sharesPct, otherPct, inflation: portfolio.settings.inflationPct };
  const ten = ok ? tenYearsOn(plan) : [];
  const start = year ?? ten[0]?.start ?? 2000;
  const run = ok ? retiredIn(start, plan) : null;
  const best = Math.max(1, ...ten.map((x) => x.real));
  return (
    <Card>
      <CardTitle>Retiring in a Bad Year</CardTitle>
      <CardDescription>The same money and spending, dropped into the real past. It shows what happened, not what will.</CardDescription>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{box("money", "Money on the day you retire (₹)")}{box("spend", "Spending a month at first (₹)")}{box("shares", "Kept in shares (%)")}{box("other", "The rest earns a year (%)", "After tax, your own guess")}</div>
      {!run ? <p className="mt-4 font-medium">Check the figures. Shares can be 0 to 100%.</p> : (
        <div aria-live="polite" className="num mt-7 grid gap-x-12 gap-y-8 lg:grid-cols-2">
          <div className="min-w-0">
            <h3 className="font-semibold">Ten years later, in the prices of the first day</h3>
            <ul className="mt-3 space-y-1.5">
              {[...ten].sort((a, b) => a.start - b.start).map((x) => { const worst = x.start === ten[0].start; return (
                <li key={x.start}><button type="button" onClick={() => setYear(x.start)} aria-pressed={x.start === start} className={cn("grid w-full grid-cols-[2.5rem_minmax(0,1fr)_6.5rem] items-center gap-3 rounded-md px-2 py-0.5 text-left text-sm hover:bg-muted", x.start === start && "bg-muted font-semibold")}><span>{x.start}</span><span aria-hidden className="h-2.5 rounded-full" style={{ width: `${Math.max(1, (x.real / best) * 100)}%`, background: worst ? "var(--caution)" : "var(--bucket-fund)" }} /><span className="text-right">{x.outIn ? `Gone in ${x.outIn}` : formatInr(x.real)}</span></button></li>); })}
            </ul>
            <p className="mt-3 text-sm text-muted-foreground">Each row is a year in which someone retired. The hardest start was {ten[0].start}.</p>
          </div>
          <div className="min-w-0">
            <Field id="by-y" label="Follow one start" className="w-44">{(a) => <Select {...a} value={start} onChange={(e) => setYear(Number(e.target.value))}>{Array.from({ length: LAST_YEAR - 2000 }, (_, i) => 2000 + i).map((y) => <option key={y} value={y}>January {y}</option>)}</Select>}</Field>
            <p className="mt-4 text-muted-foreground">Retired in January {start}</p>
            <p className="text-3xl font-semibold leading-tight">{run.outIn ? `Money gone in ${run.outIn}` : `${formatInr(run.real)} left`}</p>
            {!run.outIn && <p className="text-sm text-muted-foreground">at the end of {LAST_YEAR}, in {start} prices. {formatPct((run.real / money) * 100, 0)} of the start.</p>}
            <MoneyLine points={run.points.map((p) => ({ date: `${p.year}-01-01`, value: p.real }))} label={`Money left each year for a January ${start} start, in the prices of that year`} />
          </div>
        </div>
      )}
      <p className="mt-6 text-sm text-muted-foreground">Shares are the Nifty 50 with dividends, by calendar year, 2000 to {LAST_YEAR}. A year&apos;s spending comes out each January and rises {formatPct(portfolio.settings.inflationPct)} a year, then the split is restored. Tax and fund costs on shares are not taken off, so real results were a little lower. 26 years is a short past, and the next bad stretch can be longer or deeper.</p>
    </Card>
  );
}
