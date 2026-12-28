"use client";
import { ArrowLeft, ArrowRight, Check, CircleCheck, Lightbulb, Pencil, Printer, Save } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { touchesOf } from "@/lib/budget";
import { addDays, addMonths } from "@/lib/dates";
import { formatDate, formatInr } from "@/lib/format";
import { ideaFor } from "@/lib/ideas";
import { EMERGENCY_MONTHS, emergencyMonths } from "@/lib/money";
import { redFlags } from "@/lib/redFlags";
import { checkUp, milestones, monthName, monthNote, monthOf, season, shownMilestones, usualSpend, withSpend, yearNote, yearsRecorded, type YearNote } from "@/lib/rhythm";
import { isShare, type Share } from "@/lib/shares";
import { fromNow } from "@/lib/stories";
import { taxYearOf } from "@/lib/advanceTax";
import type { Holding, Portfolio, PortfolioAnalysis, PriceBook } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PriceUpdate } from "./ShareMix";
import { bucketName } from "./shared";

export const Signed = ({ n, words }: { n: number; words?: readonly [string, string] }) => <span className={cn("num", n < -0.5 ? "text-rose-700" : n > 0.5 && "text-emerald-700")}>{words ? "" : n < -0.5 ? "-" : n > 0.5 ? "+" : ""}{formatInr(Math.abs(n))}{words && ` ${n < 0 ? words[1] : words[0]}`}</span>;

export function DailyIdea({ portfolio, today }: { portfolio: Portfolio; today: string }) {
  const [back, setBack] = useState(0);
  const idea = ideaFor(addDays(today, -back), touchesOf(portfolio));
  return (
    <Card aria-label="Idea of the day">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Lightbulb aria-hidden className="size-4 text-amber-600" />{back === 0 ? "Idea for today" : `Idea for ${formatDate(addDays(today, -back))}`}</p>
        <span className="flex"><Button variant="ghost" size="icon" aria-label="Earlier idea" disabled={back >= 60} onClick={() => setBack(back + 1)}><ArrowLeft /></Button><Button variant="ghost" size="icon" aria-label="Later idea" disabled={back === 0} onClick={() => setBack(back - 1)}><ArrowRight /></Button></span>
      </div>
      <div aria-live="polite"><h2 className="mt-1 text-xl font-semibold">{idea.title}</h2><p className="mt-1.5 max-w-prose">{idea.text}</p>{idea.href && <a href={idea.href} className="mt-2 inline-block font-semibold underline decoration-slate-400 underline-offset-4">{idea.link}</a>}</div>
    </Card>
  );
}

interface Props {
  portfolio: Portfolio; analysis: PortfolioAnalysis; prices: PriceBook; today: string; sample: boolean;
  onPatch(p: Partial<Portfolio>, message?: string): void; onBackup(): void; onEdit(h: Holding): void; onSeen(): void;
}
export function Month(p: Props) {
  const { portfolio, analysis, prices, today } = p;
  const now = season(today);
  useEffect(() => { p.onSeen(); /* once a visit */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-6">
      <Note {...p} />
      {now && <Card className="flex flex-wrap items-center justify-between gap-4 border-l-4 border-l-caution"><div><h2 className="text-lg font-semibold">{now.title}</h2><p className="text-muted-foreground">{now.text}</p></div><a href={now.href} className="font-semibold underline underline-offset-4">{now.link}</a></Card>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <CheckUp {...p} />
        <div className="space-y-6"><SpendCheck key={(portfolio.spends ?? []).map((s) => `${s.month}${s.amount}`).join()} portfolio={portfolio} analysis={analysis} today={today} onPatch={p.onPatch} /><DailyIdea portfolio={portfolio} today={today} /></div>
      </div>
      <Milestones portfolio={portfolio} analysis={analysis} today={today} />
      {yearsRecorded(portfolio, today).length > 0 && <p><a href="#year" className="font-semibold underline decoration-slate-400 underline-offset-4">Open Year in Money</a></p>}
      {prices.fetchedAt === null && <p className="text-sm text-muted-foreground">Prices are still loading, so these figures may move a little.</p>}
    </div>
  );
}

function Note({ portfolio, analysis, prices, today, sample }: Props) {
  const n = monthNote(portfolio, analysis, today);
  const names = new Map(redFlags({ holdings: portfolio.holdings, loans: portfolio.loans ?? [], monthly: portfolio.monthlyExpenses, analysis, settings: portfolio.settings, prices, today }).map((f) => [f.id, f]));
  const fresh = n.newFlags.flatMap((id) => { const f = names.get(id); return f ? [f] : []; });
  const net = n.then && n.now ? n.now.value - n.now.owed - (n.then.value - n.then.owed) : 0;
  return (
    <section data-theme="dark" className="overflow-hidden rounded-3xl bg-stage text-foreground">
      <div className="p-6 sm:p-9">
        <h2 className="wide text-4xl sm:text-5xl">{monthName(monthOf(today))}</h2>
        {n.change && n.then && n.now ? (
          <>
            <p className="mt-4 text-lg text-muted-foreground">Since {formatDate(n.then.on)}, your net worth is</p>
            <p className="num mt-1 text-4xl font-semibold leading-none sm:text-5xl">{Math.abs(net) < 1 ? "unchanged" : `${net > 0 ? "up" : "down"} ${formatInr(Math.abs(net))}`}</p>
            <dl className="num mt-6 grid gap-x-10 gap-y-3 sm:grid-cols-3">
              <div><dt className="text-sm text-muted-foreground">You put in or took out</dt><dd className="text-xl font-semibold"><Signed n={n.change.added} /></dd></div>
              <div><dt className="text-sm text-muted-foreground">Prices and interest</dt><dd className="text-xl font-semibold"><Signed n={n.change.growth} /></dd></div>
              <div><dt className="text-sm text-muted-foreground">Loans</dt><dd className="text-xl font-semibold">{Math.abs(n.change.owed) < 1 ? "No change" : <Signed n={-n.change.owed} words={["less owed", "more owed"]} />}</dd></div>
            </dl>
          </>
        ) : <p className="mt-4 max-w-prose text-lg">{sample ? "This page is for your own money. Once you add it, each month shows what changed and why." : "This is the first month on record. Next month, this page shows what changed, and whether it came from money you added or from prices."}</p>}
      </div>
      <div aria-hidden className="line" />
      <div className="grid gap-8 p-6 sm:p-9 md:grid-cols-2">
        <div>
          <h3 className="text-lg font-semibold">New cautions</h3>
          {fresh.length ? <ul className="mt-2 space-y-2">{fresh.slice(0, 5).map((f) => <li key={f.id}><span className="font-medium">{f.title}</span><span className="block text-sm text-muted-foreground">{f.items[0]}</span></li>)}</ul> : <p className="mt-2 flex items-center gap-2 text-muted-foreground"><CircleCheck aria-hidden className="size-5 text-emerald-700" />{n.then?.flags ? "None since last time" : "None to compare with yet"}</p>}
          {n.goneFlags.length > 0 && <p className="mt-2 text-sm font-medium text-emerald-700">{n.goneFlags.length} from last time {n.goneFlags.length === 1 ? "is" : "are"} gone.</p>}
          <a href="#flags" className="mt-3 inline-block font-medium underline underline-offset-4">See every red flag</a>
        </div>
        <div>
          <h3 className="text-lg font-semibold">Dates ahead</h3>
          {n.ahead.length ? <ul className="mt-2 space-y-2">{n.ahead.slice(0, 5).map((e) => <li key={e.id} className="num"><span className="font-medium">{e.title}</span><span className="block text-sm text-muted-foreground">{formatDate(e.date)}, {fromNow(e.date, today).toLowerCase()}</span></li>)}</ul> : <p className="mt-2 text-muted-foreground">Nothing in the next 45 days.</p>}
        </div>
      </div>
    </section>
  );
}

function CheckUp({ portfolio, analysis, prices, today, onPatch, onBackup, onEdit }: Props) {
  const [sharesOpen, setSharesOpen] = useState(false);
  const steps = checkUp(portfolio, analysis, prices, today);
  const left = steps.filter((s) => !s.done).length;
  const name = (id: string) => analysis.holdings.find((v) => v.id === id)?.label ?? "";
  const save = (list: Share[]) => { onPatch({ holdings: portfolio.holdings.map((h) => list.find((x) => x.id === h.id) ?? h) }, `${list.length} share price${list.length === 1 ? "" : "s"} updated.`); setSharesOpen(false); };
  return (
    <Card>
      <CardTitle>Five-Minute Check-up</CardTitle>
      <CardDescription>{left === 0 ? "All done for this month." : `${left} of ${steps.length} left. Each ticks itself once it is up to date.`}</CardDescription>
      <ul className="mt-4 divide-y">
        {steps.map((s) => (
          <li key={s.id} className="flex items-start gap-3 py-3.5">
            <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2", s.done ? "border-emerald-600 bg-emerald-600 text-card" : "border-input")}>{s.done && <Check aria-hidden className="size-4" />}<span className="sr-only">{s.done ? "Done" : "To do"}</span></span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{s.title}</p><p className="num text-sm text-muted-foreground">{s.detail}</p>
              {!s.done && s.id === "shares" && <Button variant="outline" size="sm" className="mt-2" onClick={() => setSharesOpen(true)}>Update share prices</Button>}
              {!s.done && s.id === "backup" && <Button variant="outline" size="sm" className="mt-2" onClick={onBackup}><Save />Save a backup</Button>}
              {!s.done && s.id === "loans" && <a href="#plan/loans" className="mt-1.5 inline-block text-sm font-medium underline underline-offset-4">Update under Loans</a>}
              {!s.done && s.id === "spend" && <a href="#spend" onClick={(e) => { e.preventDefault(); document.getElementById("spend-amount")?.focus(); }} className="mt-1.5 inline-block text-sm font-medium underline underline-offset-4">Enter it</a>}
              {!s.done && (s.id === "sips" || s.id === "values") && <ul className="mt-2 flex flex-wrap gap-2">{s.ids.slice(0, 6).map((id) => <li key={id} className="max-w-full"><Button variant="outline" size="sm" className="h-auto min-h-9 max-w-full whitespace-normal py-1.5 text-left" onClick={() => onEdit(portfolio.holdings.find((h) => h.id === id)!)}><Pencil />{name(id)}</Button></li>)}</ul>}
            </div>
          </li>
        ))}
      </ul>
      {sharesOpen && <PriceUpdate shares={portfolio.holdings.filter(isShare)} today={today} onClose={() => setSharesOpen(false)} onSave={save} />}
    </Card>
  );
}

function SpendCheck({ portfolio, analysis, today, onPatch }: Pick<Props, "portfolio" | "analysis" | "today" | "onPatch">) {
  const last = monthOf(addMonths(`${monthOf(today)}-01`, -1));
  const options = [0, -1, -2].map((n) => monthOf(addMonths(`${last}-01`, n)));
  const [month, setMonth] = useState(last);
  const spends = portfolio.spends ?? [];
  const known = (m: string) => spends.find((s) => s.month === m)?.amount;
  const [text, setText] = useState(known(last) ? String(known(last)) : "");
  const [tried, setTried] = useState(false);
  const n = Number(text.replace(/[₹,\s]/g, ""));
  const ok = text.trim() !== "" && n > 0 && n <= 1e9;
  const shown = spends.slice(-12);
  const max = Math.max(1, ...shown.map((s) => s.amount));
  const usual = usualSpend(spends);
  const months = usual ? emergencyMonths(analysis, usual) : null;
  return (
    <Card>
      <CardTitle>Quick Spend Check</CardTitle>
      <CardDescription>One rough number a month. No diary.</CardDescription>
      <form className="mt-4 grid items-start gap-3 sm:grid-cols-[1fr_1fr_auto]" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (!ok) return; const next = withSpend(spends, month, n); onPatch({ spends: next, monthlyExpenses: Math.round(usualSpend(next)!) }); }}>
        <Field id="spend-month" label="Month">{(a) => <Select {...a} value={month} onChange={(e) => { setMonth(e.target.value); setText(known(e.target.value) ? String(known(e.target.value)) : ""); }}>{options.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</Select>}</Field>
        <Field id="spend-amount" label="What went out (₹)" error={tried && !ok ? "Enter an amount above 0" : undefined}>{(a) => <Input {...a} inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        <Button type="submit" className="sm:mt-6">Save</Button>
      </form>
      {shown.length > 1 && (
        <ol className="mt-5 flex h-28 items-end gap-1.5" aria-label="Spending by month">
          {shown.map((s) => <li key={s.month} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center"><span className="sr-only">{monthName(s.month)}: {formatInr(s.amount)}</span><span aria-hidden className="mx-auto w-full max-w-10 rounded-t-md" style={{ height: `${(s.amount / max) * 80}%`, background: "var(--bucket-bank)" }} /><span aria-hidden className="mt-1 text-xs text-muted-foreground">{monthName(s.month).slice(0, 3)}</span></li>)}
        </ol>
      )}
      {usual && months !== null && <p className="num mt-4 text-sm">A usual month is about <span className="font-semibold">{formatInr(usual)}</span>, so your ready money lasts <span className={cn("font-semibold", months < EMERGENCY_MONTHS.thin && "text-rose-700")}>{months.toFixed(1)} months</span>. This is the middle of your last three figures, so one costly month does not distort it.</p>}
    </Card>
  );
}

function Milestones({ portfolio, analysis, today }: Pick<Props, "portfolio" | "analysis" | "today">) {
  const { reached, next } = shownMilestones(milestones(portfolio, analysis, today));
  return (
    <Card>
      <CardTitle>Money Milestones</CardTitle>
      <CardDescription>Safety and progress only. A rise in prices never counts.</CardDescription>
      <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-2">
        <div><h3 className="font-semibold">Reached</h3>{reached.length ? <ul className="mt-2 space-y-2">{reached.map((m) => <li key={m.id} className="flex items-start gap-2.5"><CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-emerald-600" /><span className="min-w-0 break-words">{m.title}</span></li>)}</ul> : <p className="mt-2 text-muted-foreground">None yet. The nearest ones are listed here.</p>}</div>
        <div><h3 className="font-semibold">Next</h3>{next.length ? <ul className="mt-2 space-y-3.5">{next.map((m) => <li key={m.id}><p className="break-words">{m.title}</p><div aria-hidden className="mt-1 h-2 rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${m.progress * 100}%`, background: "var(--bucket-bank)" }} /></div><p className="num mt-0.5 text-sm text-muted-foreground">{m.detail}</p></li>)}</ul> : <p className="mt-2 text-muted-foreground">Nothing left on this list.</p>}</div>
      </div>
      {!portfolio.monthlyExpenses && <p className="mt-4 text-sm text-muted-foreground">Enter a month of spending to add ready money here. Loans need the amount first borrowed.</p>}
    </Card>
  );
}

export function Year({ portfolio, today }: { portfolio: Portfolio; today: string }) {
  const years = yearsRecorded(portfolio, today);
  const [pick, setPick] = useState(years[0] ?? taxYearOf(today));
  const [printing, setPrinting] = useState(false);
  const n = yearNote(portfolio, pick, today);
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done, { once: true });
    const open = setTimeout(() => window.print(), 60);
    return () => { clearTimeout(open); window.removeEventListener("afterprint", done); };
  }, [printing]);
  if (!n) return <Card><h2 className="wide text-3xl">Year in Money</h2><p className="mt-3 max-w-prose text-muted-foreground">This needs at least two monthly records in one tax year. One is saved quietly each month you visit, so it fills in by itself.</p></Card>;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {years.length > 1 && <Field id="yr" label="Tax year" className="w-44">{(a) => <Select {...a} value={pick} onChange={(e) => setPick(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>{y}-{String((y + 1) % 100).padStart(2, "0")}</option>)}</Select>}</Field>}
        <Button variant="outline" onClick={() => setPrinting(true)}><Printer />Print or save as PDF</Button>
      </div>
      <Card className="p-6 sm:p-10"><YearBody n={n} /></Card>
      {printing && createPortal(<article className="report" style={{ color: "#0f172a" }}><YearBody n={n} /><p style={{ marginTop: 24, fontSize: 12 }}>ArthaGuard. Educational analytics only. Not a SEBI-registered Investment Adviser.</p></article>, document.body)}
    </div>
  );
}
function YearBody({ n }: { n: YearNote }) {
  const net = n.to.value - n.to.owed - (n.from.value - n.from.owed);
  const line = (label: string, value: React.ReactNode, note?: string) => <div className="grid gap-x-6 border-t py-4 sm:grid-cols-[1fr_auto]"><dt className="text-lg">{label}{note && <span className="block text-sm text-muted-foreground">{note}</span>}</dt><dd className="num text-2xl font-semibold sm:text-right">{value}</dd></div>;
  return (
    <div className="num">
      <h2 className="wide text-4xl sm:text-5xl">{n.whole ? "Your year in money" : "Your year so far"}</h2>
      <p className="mt-2 text-muted-foreground">Tax year {n.name}, from {formatDate(n.from.on)} to {formatDate(n.to.on)}</p>
      <dl className="mt-7">
        {line("Net worth at the start", formatInr(n.from.value - n.from.owed))}
        {line("Net worth at the end", formatInr(n.to.value - n.to.owed), Math.abs(net) < 1 ? undefined : `${net > 0 ? "Up" : "Down"} ${formatInr(Math.abs(net))}`)}
        {line(n.change.added >= 0 ? "You added" : "You took out", formatInr(Math.abs(n.change.added)), "Money moved in, less money moved out")}
        {line("Prices and interest", <Signed n={n.change.growth} />)}
        {Math.abs(n.change.owed) > 0.5 && line("Loans", `${formatInr(Math.abs(n.change.owed))} ${n.change.owed < 0 ? "less owed" : "more owed"}`)}
        {n.biggest && line("The biggest change", <Signed n={n.biggest.value} />, bucketName(n.biggest.bucket))}
        {n.taxPaid !== null && line("Tax paid outside salary", formatInr(n.taxPaid), "From the advance tax planner, TDS included")}
        {n.spent !== null && line("Spending you noted", formatInr(n.spent))}
      </dl>
    </div>
  );
}
