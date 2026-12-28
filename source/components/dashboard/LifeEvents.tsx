"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { ASSET_TYPES, postTaxRate } from "@/lib/catalog";
import { daysBetween } from "@/lib/dates";
import { formatDate, formatInr, formatPct } from "@/lib/format";
import { LIFE_EVENTS } from "@/lib/lifeEvents";
import { realReturnPct } from "@/lib/mathEngine";
import { emergencyMonths, goalFacts, linkedGoals, loanBalance, loanFacts, prepay } from "@/lib/money";
import { RATES } from "@/lib/rates";
import type { BankHolding, Portfolio, PortfolioAnalysis } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DataTable } from "./DataTable";
import { Return } from "./shared";

interface Props { portfolio: Portfolio; analysis: PortfolioAnalysis; today: string; onPatch(p: Partial<Portfolio>, message?: string): void }
export function LifeEvents(p: Props) {
  return <div className="space-y-6"><SomethingChanged {...p} /><FdMaturing {...p} /><BonusPlanner {...p} /></div>;
}

function SomethingChanged({ portfolio, onPatch }: Props) {
  const all = portfolio.events ?? {};
  const [id, setId] = useState<string | null>(LIFE_EVENTS.find((e) => { const n = all[e.id]?.length ?? 0; return n > 0 && n < e.tasks.length; })?.id ?? null);
  const e = LIFE_EVENTS.find((x) => x.id === id);
  const done = new Set(e ? all[e.id] ?? [] : []);
  const toggle = (task: string) => { if (!e) return; const next = new Set(done); if (next.has(task)) next.delete(task); else next.add(task); onPatch({ events: { ...all, [e.id]: [...next] } }); };
  return (
    <Card>
      <CardTitle>Something Changed</CardTitle>
      <CardDescription>A short list for the days when money papers change. Pick one.</CardDescription>
      <div role="group" aria-label="What changed" className="mt-4 flex flex-wrap gap-2">{LIFE_EVENTS.map((x) => <button key={x.id} type="button" aria-pressed={id === x.id} onClick={() => setId(id === x.id ? null : x.id)} className={cn("min-h-10 rounded-full border px-4 transition-colors", id === x.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>{x.name}</button>)}</div>
      {e && (
        <div className="mt-6">
          <p className="max-w-prose">{e.intro}</p>
          <p className="num mt-1 text-sm text-muted-foreground" aria-live="polite">{done.size} of {e.tasks.length} ticked</p>
          <ul className="mt-2 divide-y">
            {e.tasks.map((t) => (
              <li key={t.id} className="flex items-start gap-3 py-3.5">
                <input id={`ev-${t.id}`} type="checkbox" checked={done.has(t.id)} onChange={() => toggle(t.id)} className="mt-1 size-5 shrink-0 accent-primary" />
                <div className="min-w-0"><label htmlFor={`ev-${t.id}`} className={cn("font-semibold", done.has(t.id) && "text-muted-foreground")}>{t.title}</label><p className="max-w-prose text-sm text-muted-foreground">{t.why} {t.href && <a href={t.href} className="font-medium text-foreground underline underline-offset-4">Open it here</a>}</p></div>
              </li>
            ))}
          </ul>
          {done.size === e.tasks.length && <p className="mt-2 flex items-center gap-2 font-medium"><Check aria-hidden className="size-5 text-emerald-600" />That is everything on this list.</p>}
        </div>
      )}
    </Card>
  );
}

/** Kinds with a fixed rate now, in order of how long the money is tied up. No names, no ranking. */
const AFTER = ["po-savings", "bank-fd", "po-td", "nsc", "scss", "rbi-bond", "ppf"];
function FdMaturing({ portfolio, analysis, today }: Props) {
  const list = portfolio.holdings.filter((h): h is BankHolding => h.bucket === "bank" && h.maturityDate !== null && ["FD", "RD", "Post Office TD", "NSC"].includes(h.schemeType)).sort((a, b) => (a.maturityDate! < b.maturityDate! ? -1 : 1));
  const [id, setId] = useState("");
  const [years, setYears] = useState(3);
  const h = list.find((x) => x.id === id) ?? list.find((x) => x.maturityDate! >= today) ?? list[0];
  if (!h) return <Card><CardTitle>FD Maturing</CardTitle><p className="mt-2 text-muted-foreground">Add a deposit with its maturity date. Two weeks before it ends, this lays the choices side by side.</p></Card>;
  const left = daysBetween(today, h.maturityDate!);
  const value = analysis.holdings.find((v) => v.id === h.id)?.value ?? 0;
  const expired = today > RATES.smallSavings.validUntil;
  const rows = ASSET_TYPES.filter((a) => AFTER.includes(a.id)).sort((a, b) => AFTER.indexOf(a.id) - AFTER.indexOf(b.id));
  const loan = (portfolio.loans ?? []).filter((l) => loanBalance(l, today) > 0).sort((a, b) => b.ratePct - a.ratePct)[0];
  return (
    <Card>
      <CardTitle>FD Maturing</CardTitle>
      <CardDescription>What the same money could do next, after tax. Many deposits renew by themselves, so the choice comes before the date.</CardDescription>
      <div className="mt-4 grid max-w-2xl gap-4 sm:grid-cols-2">
        <Field id="fm-h" label="Deposit">{(a) => <Select {...a} value={h.id} onChange={(e) => setId(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{x.bankName} {x.schemeType}, {formatDate(x.maturityDate!)}</option>)}</Select>}</Field>
        <Field id="fm-y" label="If you will not need it for">{(a) => <Select {...a} value={years} onChange={(e) => setYears(Number(e.target.value))}>{[1, 2, 3, 5].map((y) => <option key={y} value={y}>{y} year{y === 1 ? "" : "s"}</option>)}</Select>}</Field>
      </div>
      <p className={cn("num mt-4 rounded-xl p-4", left >= 0 && left <= 14 ? "bg-amber-100 text-amber-950" : "bg-muted")}><span className="font-semibold">{left < 0 ? `Matured on ${formatDate(h.maturityDate!)}.` : left === 0 ? "Matures today." : `Matures in ${left} day${left === 1 ? "" : "s"}, on ${formatDate(h.maturityDate!)}.`}</span> Worth {formatInr(value)} now, at {formatPct(h.ratePct, 2)}.</p>
      <div className="mt-5">
        <DataTable label="Choices after maturity" minWidth="46rem" rowKey={(a) => a.id} rows={rows} columns={[
          { label: "Kind", cell: (a) => <>{a.name}{a.who && <span className="block font-normal text-muted-foreground">{a.who.text}</span>}</> },
          { label: "Rate", right: true, cell: (a) => formatPct(a.rate(years)!, 2) },
          { label: "After tax", right: true, cell: (a) => formatPct(postTaxRate(a, years, portfolio.settings)!, 2) },
          { label: "After inflation", right: true, cell: (a) => <Return pct={realReturnPct(postTaxRate(a, years, portfolio.settings)!, portfolio.settings.inflationPct)} /> },
          { label: "Money is free", cell: (a) => <span className={cn(a.lockYears > years && "font-medium text-amber-800")}>{a.lockText}{a.lockYears > years && ". Longer than you said"}</span> },
        ]} />
      </div>
      {loan && <p className="num mt-4">Your {loan.name} costs {formatPct(loan.ratePct, 2)} a year. <a href="#plan/loans" className="font-medium underline underline-offset-4">Compare it with the deposit</a></p>}
      <p className="mt-3 text-sm text-muted-foreground">Listed by how long the money is tied up. Bank rate is the middle of our dated list from {formatDate(RATES.bankFd.asOf)}, so ask your own bank. {expired ? <span className="font-medium text-amber-800">Government rates shown were valid until {formatDate(RATES.smallSavings.validUntil)}.</span> : `Government rates are for ${RATES.smallSavings.period}.`} Kinds that move with markets are left out, because they have no rate to show.</p>
    </Card>
  );
}

function BonusPlanner({ portfolio, analysis, today }: Props) {
  const [text, setText] = useState("100000");
  const n = Number(text.replace(/[₹,\s]/g, ""));
  const ok = n > 0 && n <= 1e11;
  const loans = (portfolio.loans ?? []).filter((l) => loanFacts(l, today).monthsLeft);
  const goals = linkedGoals(portfolio.goals, analysis).filter((g) => g.date > today);
  const [loanId, setLoan] = useState("");
  const [goalId, setGoal] = useState("");
  const loan = loans.find((l) => l.id === loanId) ?? [...loans].sort((a, b) => b.ratePct - a.ratePct)[0];
  const goal = goals.find((g) => g.id === goalId) ?? goals[0];
  const spend = portfolio.monthlyExpenses ?? 0;
  const ready = spend ? emergencyMonths(analysis, spend) : null;
  const col = (title: string, body: React.ReactNode) => <section className="rounded-xl border p-5"><h3 className="font-semibold">{title}</h3><div className="num mt-3">{body}</div></section>;
  const big = (t: string) => <p className="text-2xl font-semibold leading-tight">{t}</p>;
  const pp = loan && ok ? prepay(loan, 0, n, today) : null;
  const g0 = goal ? goalFacts(goal, portfolio.settings.inflationPct, today) : null;
  const g1 = goal && ok ? goalFacts({ ...goal, saved: goal.saved + n }, portfolio.settings.inflationPct, today) : null;
  return (
    <Card>
      <CardTitle>Bonus Planner</CardTitle>
      <CardDescription>One sum, three uses, side by side.</CardDescription>
      <Field id="bp" label="Bonus you will actually receive, after tax (₹)" className="mt-4 max-w-sm" error={ok ? undefined : "Enter an amount above 0"}>{(a) => <Input {...a} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      {ok && (
        <div aria-live="polite" className="mt-5 grid gap-4 md:grid-cols-3">
          {col("Towards a loan", pp && loan ? <>{loans.length > 1 && <Select aria-label="Loan" className="mb-3" value={loan.id} onChange={(e) => setLoan(e.target.value)}>{loans.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>}{big(`${formatInr(pp.interestSaved!)} less interest`)}<p className="mt-1 text-sm text-muted-foreground">{pp.then.owed <= 0 ? `Clears ${loan.name}${n > pp.now.owed + 1 ? `, with ${formatInr(n - pp.now.owed)} left` : ""}` : `${loan.name} ends ${pp.monthsSaved} month${pp.monthsSaved === 1 ? "" : "s"} sooner`}. The money cannot be taken back.</p></> : <p className="text-muted-foreground">No loan with an EMI is listed.</p>)}
          {col("Towards a goal", goal && g0 && g1 ? <>{goals.length > 1 && <Select aria-label="Goal" className="mb-3" value={goal.id} onChange={(e) => setGoal(e.target.value)}>{goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select>}{big(`${formatPct(g0.readyPct, 0)} to ${formatPct(g1.readyPct, 0)}`)}<p className="mt-1 text-sm text-muted-foreground">of {goal.name} set aside, at what it would cost by {formatDate(goal.date)}.</p></> : <p className="text-muted-foreground">No goal is listed.</p>)}
          {col("Kept as ready money", ready !== null ? <>{big(`${ready.toFixed(1)} to ${(ready + n / spend).toFixed(1)} months`)}<p className="mt-1 text-sm text-muted-foreground">of household spending within reach. It earns the least, but it is there on a bad day.</p></> : <p className="text-muted-foreground">Enter a month of spending under Ready money first.</p>)}
        </div>
      )}
    </Card>
  );
}
