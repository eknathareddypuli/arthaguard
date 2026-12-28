"use client";
import { CalendarPlus, Link2, Pencil, Plus, Trash2 } from "lucide-react";
import { Tabs } from "radix-ui";
import { Fragment, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { advanceTax, ADVANCE_TAX_FROM_INR, DEFERRAL_PCT_A_MONTH, taxEvents, taxYearOf, type TaxInputs } from "@/lib/advanceTax";
import { download } from "@/lib/backup";
import { exampleInr, formatDate, formatInr, formatPct } from "@/lib/format";
import { coverFacts, depositAgainstLoan, EMERGENCY_MONTHS, emergencyMonths, goalFacts, linkedGoals, loanBalance, pctTaken, loanFacts, prepay, retirement, toIcs } from "@/lib/money";
import { NEAR_MATURITY_DAYS } from "@/lib/taxRules";
import { LOAN_KINDS, OWNERS, type BankHolding, type Goal, type Holding, type Loan, type Portfolio, type PortfolioAnalysis, type Settings } from "@/lib/types";
import { goalSchema, loanSchema } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { LifeEvents } from "./LifeEvents";
import { FamilyFile } from "./FamilyFile";
import { BadYear, Buckets, LifeLine } from "./Later";
import { TargetMix } from "./Mix";
import { GainWords, owedBy, reportFor } from "./Sold";
import { BreakTool, LadderTool } from "../pages/more";
import { amount, num, show, useFigures } from "./figures";
import { PriceTag, showActiveTab } from "./shared";


interface Item { key: string; label: string; type?: string; hint?: string; options?: readonly { value: string; label: string }[]; wide?: boolean }
/** One small form for loans and goals. `check` returns the errors by field, or null when it saved. */
function ItemForm({ title, items, initial, check, onClose }: { title: string; items: readonly Item[]; initial: Record<string, string>; check(v: Record<string, string>): Record<string, string> | null; onClose(): void }) {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const put = (key: string, value: string) => { setErrors(({ [key]: _, ...rest }) => rest); setV({ ...v, [key]: value }); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const bad = check(v);
    if (!bad) return;
    setErrors(bad);
    requestAnimationFrame(() => document.getElementById(`i-${Object.keys(bad)[0]}`)?.focus());
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={title} description="Saved only in this browser. Leave out PAN, phone and account numbers.">
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {items.map((f) => (
          <Field key={f.key} id={`i-${f.key}`} label={f.label} hint={f.hint} error={errors[f.key]} className={f.wide ? "sm:col-span-2" : ""}>
            {(a) => f.options
              ? <Select {...a} value={v[f.key]} onChange={(e) => put(f.key, e.target.value)}>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
              : <Input {...a} type={f.type ?? "text"} inputMode={f.type === "date" || f.key === "name" ? undefined : "decimal"} autoComplete="off" value={v[f.key]} onChange={(e) => put(f.key, e.target.value)} />}
          </Field>
        ))}
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Save</Button></div>
      </form>
    </Dialog>
  );
}
const issues = (list: readonly { path: PropertyKey[]; message: string }[]) => { const out: Record<string, string> = {}; for (const i of list) out[String(i.path[0])] ??= i.message; return out; };
const opts = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x === "Self" ? "Mine" : x }));

const Actions = ({ name, onEdit, onRemove }: { name: string; onEdit(): void; onRemove(): void }) => (
  <span className="flex shrink-0"><Button variant="ghost" size="icon" aria-label={`Edit ${name}`} onClick={onEdit}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Remove ${name}`} onClick={onRemove}><Trash2 /></Button></span>
);

const LOAN_NOTE: Partial<Record<Loan["kind"], string>> = {
  "Gold loan": "If the loan is not repaid, the lender can sell the gold.",
  "Credit card": "Paying only the minimum keeps the rest growing at this rate, which is among the highest.",
  "Loan against FD": "The deposit stays blocked until this is repaid.",
};
const years = (months: number) => (months < 24 ? `${months} month${months === 1 ? "" : "s"}` : `${(months / 12).toFixed(1)} years`);

interface LoanProps { loans: readonly Loan[]; today: string; onChange(l: Loan[], message?: string): void }
export function Loans({ loans, today, onChange }: LoanProps) {
  const [edit, setEdit] = useState<Loan | "new" | null>(null);
  const cur = edit === "new" ? null : edit;
  const total = loans.reduce((s, l) => s + loanBalance(l, today), 0);
  return (
    <Card>
      <CardTitle>Loans</CardTitle>
      <CardDescription>Taken off your total net worth.</CardDescription>
      {loans.length > 0 && <p className="mt-4 text-3xl font-semibold leading-none"><span className="num">{formatInr(total)}</span> <span className="text-base font-normal text-muted-foreground">owed</span></p>}
      <ul className="mt-3 divide-y">
        {loans.map((l) => {
          const f = loanFacts(l, today);
          return (
            <li key={l.id} className="flex items-start justify-between gap-3 py-4">
              <div className="num min-w-0">
                <p className="break-words font-semibold">{l.name}{l.owner && <span className="font-normal text-muted-foreground"> ({l.owner})</span>}</p>
                <p>{formatInr(f.owed)} at {formatPct(l.ratePct, 2)}</p>
                <p className="text-sm text-muted-foreground">
                  {f.owed <= 0 ? "Should be paid off by now. Remove it if it is."
                    : f.monthsLeft === null ? (l.emi > 0 ? <span className="font-medium text-rose-700">The EMI does not cover the interest, so this loan grows.</span> : "No monthly payment entered, so interest keeps adding up.")
                      : <>EMI {formatInr(l.emi)}, {years(f.monthsLeft)} left. Interest still to pay: {formatInr(f.interestLeft!)}</>}
                </p>
                {LOAN_NOTE[l.kind] && <p className="mt-1 text-sm">{LOAN_NOTE[l.kind]}</p>}
                <PriceTag text={`Balance you entered, ${formatDate(l.asOf)}`} old={Date.parse(today) - Date.parse(l.asOf) > 180 * 86_400_000} />
              </div>
              <Actions name={l.name} onEdit={() => setEdit(l)} onRemove={() => onChange(loans.filter((x) => x.id !== l.id), `Removed ${l.name}.`)} />
            </li>
          );
        })}
      </ul>
      <Button variant="outline" className="mt-2" onClick={() => setEdit("new")}><Plus />Add a loan</Button>
      {edit && (
        <ItemForm
          title={cur ? "Edit loan" : "Add a loan"} onClose={() => setEdit(null)}
          initial={{ kind: cur?.kind ?? "Home loan", name: cur?.name ?? "", outstanding: cur ? String(Math.round(loanBalance(cur, today))) : "", ratePct: cur ? String(cur.ratePct) : "", emi: cur ? String(cur.emi) : "", first: cur?.first ? String(cur.first) : "", owner: cur?.owner ?? "Self" }}
          items={[
            { key: "kind", label: "Kind of loan", options: opts(LOAN_KINDS) }, { key: "name", label: "Name", hint: "A plain label, such as Flat" },
            { key: "outstanding", label: "Still owed today (₹)", hint: "From your loan statement" }, { key: "ratePct", label: "Interest rate (% a year)" },
            { key: "emi", label: "EMI a month (₹)", hint: "Enter 0 if there is none" }, { key: "first", label: "Borrowed at the start (₹), if you know it", hint: "Shows how much is repaid" }, { key: "owner", label: "Whose is it?", options: opts(OWNERS) },
          ]}
          check={(v) => {
            const p = loanSchema.safeParse({ id: cur?.id ?? crypto.randomUUID(), kind: v.kind, name: v.name.trim() || v.kind, outstanding: num(v.outstanding), asOf: today, ratePct: num(v.ratePct), emi: num(v.emi), ...(v.first.trim() ? { first: num(v.first) } : {}), ...(v.owner === "Self" ? {} : { owner: v.owner }) });
            if (!p.success) return issues(p.error.issues);
            onChange(cur ? loans.map((x) => (x.id === cur.id ? p.data : x)) : [...loans, p.data]);
            setEdit(null);
            return null;
          }}
        />
      )}
    </Card>
  );
}

const DEPOSITS = ["FD", "RD", "Savings", "Post Office TD"];
/** The same rupees for a year, both ways. Arithmetic only: which one matters more is the visitor's call. */
export function LoanOrDeposit({ holdings, analysis, loans, today }: { holdings: readonly Holding[]; analysis: PortfolioAnalysis; loans: readonly Loan[]; today: string }) {
  const deposits = holdings.flatMap((h) => { const v = analysis.holdings.find((x) => x.id === h.id); return h.bucket === "bank" && DEPOSITS.includes(h.schemeType) && v && v.value > 0 ? [v] : []; });
  const owed = loans.filter((l) => loanBalance(l, today) > 0);
  const [d, setD] = useState("");
  const [l, setL] = useState("");
  const dep = deposits.find((x) => x.id === d) ?? deposits[0];
  const loan = owed.find((x) => x.id === l) ?? [...owed].sort((a, b) => b.ratePct - a.ratePct)[0];
  if (!dep || !loan) return (
    <Card><CardTitle>Loan against a deposit</CardTitle><p className="mt-2 text-muted-foreground">Add a loan and a bank deposit to see what the same money earns in one and costs in the other.</p></Card>
  );
  const amount = Math.min(dep.value, loanBalance(loan, today));
  const r = depositAgainstLoan(amount, dep.postTaxPct, loan.ratePct);
  const max = Math.max(r.earns, r.costs, 1);
  const bar = (label: string, value: number, pct: number, color: string) => (
    <div><div className="num flex justify-between gap-3"><span>{label}, {formatPct(pct, 2)}</span><span className="font-semibold">{formatInr(value)}</span></div><div aria-hidden className="mt-1.5 h-3 rounded-full" style={{ width: `${Math.max(1, (value / max) * 100)}%`, background: color }} /></div>
  );
  return (
    <Card>
      <CardTitle>Loan against a deposit</CardTitle>
      <CardDescription>What the same {formatInr(amount)} does in one year.</CardDescription>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field id="ld-d" label="Deposit">{(a) => <Select {...a} value={dep.id} onChange={(e) => setD(e.target.value)}>{deposits.map((x) => <option key={x.id} value={x.id}>{x.label} {x.subType}</option>)}</Select>}</Field>
        <Field id="ld-l" label="Loan">{(a) => <Select {...a} value={loan.id} onChange={(e) => setL(e.target.value)}>{owed.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
      </div>
      <div aria-live="polite" className="mt-5 space-y-4">
        {bar("The deposit earns, after tax", r.earns, dep.postTaxPct, "var(--bucket-bank)")}
        {bar("The loan costs", r.costs, loan.ratePct, "var(--caution)")}
        <p className="num text-lg font-semibold">{Math.abs(r.gap) < 1 ? "The two are about equal." : r.gap > 0 ? `The loan costs ${formatInr(r.gap)} more than the deposit earns.` : `The deposit earns ${formatInr(-r.gap)} more than the loan costs.`}</p>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">Not counted: a penalty for breaking the deposit, charges for repaying a loan early, and any tax benefit on a home loan. Money used on a loan is no longer there for an emergency.</p>
    </Card>
  );
}

export function EmergencyMonths({ analysis, monthly, onSave }: { analysis: PortfolioAnalysis; monthly: number | undefined; onSave(n: number | undefined): void }) {
  const [text, setText] = useState(monthly ? String(monthly) : "");
  const n = num(text);
  const ok = n > 0 && n <= 1e9;
  const months = ok ? emergencyMonths(analysis, n) : 0;
  const ready = (analysis.metrics.totalValueInr * analysis.metrics.liquidEmergencyPct) / 100;
  const thin = months < EMERGENCY_MONTHS.thin;
  const save = () => { if (ok && n !== monthly) onSave(n); else if (text.trim() === "" && monthly) onSave(undefined); };
  return (
    <Card>
      <CardTitle>Emergency months</CardTitle>
      <CardDescription>How long your ready money covers the household.</CardDescription>
      <Field id="em" label="Spending in a normal month, EMIs included (₹)" className="mt-4 max-w-sm" error={text.trim() && !ok ? "Enter an amount above 0" : undefined}>{(a) => <Input {...a} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") save(); }} />}</Field>
      <div aria-live="polite">
        {ok && (
          <>
            <p className="mt-5 text-muted-foreground">Your ready money lasts</p>
            <p className={cn("num mt-1 text-4xl font-semibold leading-none", thin && "text-rose-700")}>{months < 0.95 ? "Under 1 month" : `${months < 10 ? months.toFixed(1) : Math.round(months)} months`}</p>
            <div aria-hidden className="relative mt-4 h-3 rounded-full bg-muted"><span className={cn("absolute inset-y-0 left-0 rounded-full", months < EMERGENCY_MONTHS.usual ? "bg-amber-500" : "bg-emerald-600")} style={{ width: `${Math.min(100, (months / 12) * 100)}%` }} />{[3, 6].map((x) => <span key={x} className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `${(x / 12) * 100}%` }} />)}</div>
            <p className="mt-3 text-sm text-muted-foreground">The lines mark 3 and 6 months, the range most people use as a guide. If income is uneven or one person earns, more is common.</p>
          </>
        )}
        <p className="num mt-3 text-sm">Ready money: {formatInr(ready)}, in savings, deposits that mature within {NEAR_MATURITY_DAYS} days and debt funds.</p>
      </div>
    </Card>
  );
}

/** Ties what is already owned to a goal. One holding can serve several goals, up to 100% in all. */
function LinkForm({ goal, goals, analysis, onSave, onClose }: { goal: Goal; goals: readonly Goal[]; analysis: PortfolioAnalysis; onSave(links: NonNullable<Goal["links"]>): void; onClose(): void }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries((goal.links ?? []).map((l) => [l.id, String(l.pct)])));
  const free = (id: string) => Math.max(0, 100 - pctTaken(goals, id, goal.id));
  const pct = (id: string) => (v[id]?.trim() ? num(v[id]) : 0);
  const bad = (id: string) => !(pct(id) >= 0 && pct(id) <= free(id) + 1e-9);
  const list = analysis.holdings.filter((h) => h.value > 0);
  const ok = !list.some((h) => bad(h.id));
  const total = list.reduce((s, h) => s + (bad(h.id) ? 0 : (h.value * pct(h.id)) / 100), 0);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={`What is set aside for ${goal.name}?`} description="Type how much of each holding is for this goal. Leave the rest empty. It then follows the value by itself.">
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (ok) { onSave(list.filter((h) => pct(h.id) > 0).map((h) => ({ id: h.id, pct: pct(h.id) }))); onClose(); } }}>
        <ul className="divide-y">{list.map((h) => <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_6.5rem] items-start gap-4 py-3"><label htmlFor={`lk-${h.id}`} className="min-w-0"><span className="block break-words font-medium">{h.label}</span><span className="num block text-sm text-muted-foreground">{h.subType}, {formatInr(h.value)}{free(h.id) < 100 ? `. ${formatPct(free(h.id), 0)} is free, other goals use the rest` : ""}</span>{bad(h.id) && <span className="block text-sm text-rose-700">Enter 0 to {free(h.id)}</span>}</label><span className="flex items-center gap-1.5"><Input id={`lk-${h.id}`} inputMode="decimal" autoComplete="off" aria-invalid={bad(h.id)} value={v[h.id] ?? ""} onChange={(e) => setV({ ...v, [h.id]: e.target.value })} className="text-right" />%</span></li>)}</ul>
        <div className="sticky -bottom-6 -mx-6 -mb-6 flex flex-wrap items-center justify-between gap-3 border-t bg-card px-6 py-4"><p aria-live="polite" className="num"><span className="font-semibold">{formatInr(total)}</span> linked</p><span className="flex gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!ok}>Save</Button></span></div>
      </form>
    </Dialog>
  );
}

export function Goals({ goals, analysis, settings, today, onChange }: { goals: readonly Goal[]; analysis: PortfolioAnalysis; settings: Settings; today: string; onChange(g: Goal[], message?: string): void }) {
  const [edit, setEdit] = useState<Goal | "new" | null>(null);
  const cur = edit === "new" ? null : edit;
  const [linking, setLinking] = useState<Goal | null>(null);
  const full = linkedGoals(goals, analysis);
  return (
    <Card>
      <CardTitle>Goal check</CardTitle>
      <CardDescription>What prices add by then, at {formatPct(settings.inflationPct)} inflation. School, college and medical costs have often risen faster.</CardDescription>
      <ul className="mt-3 divide-y">
        {goals.map((g) => {
          const all = full.find((x) => x.id === g.id)!.saved;
          const f = goalFacts({ ...g, saved: all }, settings.inflationPct, today);
          const names = (g.links ?? []).flatMap((l) => { const h = analysis.holdings.find((x) => x.id === l.id); return h ? [`${formatPct(l.pct, 0)} of ${h.label}`] : []; });
          const past = g.date <= today;
          return (
            <li key={g.id} className="py-4">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words text-lg font-semibold">{g.name}</p><p className="text-sm text-muted-foreground">{formatDate(g.date)}{past ? ", which has passed" : ""}</p></div><Actions name={g.name} onEdit={() => setEdit(g)} onRemove={() => onChange(goals.filter((x) => x.id !== g.id), `Removed ${g.name}.`)} /></div>
              <div aria-hidden className="mt-2 flex h-3.5 overflow-hidden rounded-full border border-dashed border-input"><span style={{ width: `${f.readyPct}%`, background: "var(--bucket-bank)" }} /></div>
              <dl className="num mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
                <dt>Costs today</dt><dd className="text-right font-medium">{formatInr(g.costToday)}</dd>
                <dt>Inflation adds</dt><dd className="text-right font-medium">{formatInr(f.addedByInflation)}</dd>
                <dt>Would cost then</dt><dd className="text-right font-semibold">{formatInr(f.futureCost)}</dd>
                <dt>Set aside so far</dt><dd className="text-right font-medium">{formatInr(all)} ({formatPct(f.readyPct, 0)})</dd>
                {f.gap > 0 && <><dt>Still to find</dt><dd className="text-right font-semibold">{formatInr(f.gap)}</dd></>}
                {f.perMonth !== null && f.gap > 0 && <><dt>Spread over the months left</dt><dd className="text-right font-medium">{formatInr(f.perMonth)} a month</dd></>}
              </dl>
              {names.length > 0 && <p className="mt-2 text-sm text-muted-foreground">Counts {names.join(", ")}{g.saved > 0 ? `, and ${formatInr(g.saved)} you typed` : ""}, before tax.</p>}
              {analysis.holdings.length > 0 && <Button variant="outline" size="sm" className="mt-3" onClick={() => setLinking(g)}><Link2 />{names.length ? "Change linked holdings" : "Link holdings"}</Button>}
            </li>
          );
        })}
      </ul>
      {goals.length > 0 && <p className="mb-3 text-sm text-muted-foreground">No growth is assumed on what you set aside, because nobody knows it.</p>}
      <Button variant="outline" className="mt-1" onClick={() => setEdit("new")}><Plus />Add a goal</Button>
      {linking && <LinkForm goal={linking} goals={goals} analysis={analysis} onClose={() => setLinking(null)} onSave={(links) => onChange(goals.map((x) => (x.id === linking.id ? { ...x, links } : x)))} />}
      {edit && (
        <ItemForm
          title={cur ? "Edit goal" : "Add a goal"} onClose={() => setEdit(null)}
          initial={{ name: cur?.name ?? "", date: cur?.date ?? "", costToday: cur ? String(cur.costToday) : "", saved: cur ? String(cur.saved) : "" }}
          items={[{ key: "name", label: "Goal", hint: "Such as College fees" }, { key: "date", label: "When you need it", type: "date" }, { key: "costToday", label: "What it costs today (₹)" }, { key: "saved", label: "Set aside for it (₹)", hint: "Leave out holdings you link to this goal. Enter 0 if nothing else" }]}
          check={(v) => {
            const p = goalSchema.safeParse({ id: cur?.id ?? crypto.randomUUID(), name: v.name, date: v.date, costToday: num(v.costToday), saved: num(v.saved), ...(cur?.links ? { links: cur.links } : {}) });
            if (!p.success) return issues(p.error.issues);
            if (p.data.date <= today) return { date: "Choose a date in the future" };
            onChange(cur ? goals.map((x) => (x.id === cur.id ? p.data : x)) : [...goals, p.data]);
            setEdit(null);
            return null;
          }}
        />
      )}
    </Card>
  );
}



export function Prepay({ loans, today }: { loans: readonly Loan[]; today: string }) {
  const open = loans.filter((l) => loanFacts(l, today).monthsLeft);
  const [id, setId] = useState("");
  const [extra, setExtra] = useState("2000");
  const [once, setOnce] = useState("");
  const loan = open.find((l) => l.id === id) ?? open[0];
  const [a, b] = [amount(extra), amount(once)];
  const ok = a >= 0 && b >= 0;
  if (!loan) return <Card><CardTitle>Loan Prepay</CardTitle><p className="mt-2 text-muted-foreground">Add a loan with its EMI to see what a little extra each month does.</p></Card>;
  const r = ok ? prepay(loan, a, b, today) : null;
  return (
    <Card>
      <CardTitle>Loan Prepay</CardTitle>
      <CardDescription>What paying a little more does to a loan, with the same rate throughout.</CardDescription>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Field id="pp-l" label="Loan">{(p) => <Select {...p} value={loan.id} onChange={(e) => setId(e.target.value)}>{open.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
        <Field id="pp-m" label="Extra each month (₹)" error={a >= 0 ? undefined : "Enter an amount"}>{(p) => <Input {...p} inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} />}</Field>
        <Field id="pp-o" label="One payment now (₹)" error={b >= 0 ? undefined : "Enter an amount"}>{(p) => <Input {...p} inputMode="decimal" value={once} onChange={(e) => setOnce(e.target.value)} />}</Field>
      </div>
      {r && r.monthsSaved !== null && (
        <div aria-live="polite" className="mt-5">
          <p className="num text-3xl font-semibold leading-tight">{r.then.owed <= 0 ? "This clears the loan" : r.monthsSaved === 0 ? "No change yet" : `${years(r.monthsSaved)} sooner`}</p>
          <p className="num mt-1 text-lg">Interest saved: <span className="font-semibold">{formatInr(r.interestSaved!)}</span></p>
          <dl className="num mt-4 grid grid-cols-[1fr_auto_auto] gap-x-5 gap-y-1.5 text-sm">
            <dt><span className="sr-only">Compared</span></dt><dd className="text-right text-muted-foreground">Now</dd><dd className="text-right text-muted-foreground">With extra</dd>
            <dt>Time left</dt><dd className="text-right">{years(r.now.monthsLeft!)}</dd><dd className="text-right font-medium">{years(r.then.monthsLeft!)}</dd>
            <dt>Interest still to pay</dt><dd className="text-right">{formatInr(r.now.interestLeft!)}</dd><dd className="text-right font-medium">{formatInr(r.then.interestLeft!)}</dd>
          </dl>
        </div>
      )}
      <p className="mt-4 text-sm text-muted-foreground">Ask the lender two things first: whether it charges for early payment, and that the extra shortens the loan instead of lowering the EMI. Money paid in cannot be taken back for an emergency.</p>
    </Card>
  );
}

export function CoverCheck({ portfolio, today, onSave }: { portfolio: Portfolio; today: string; onSave(c: NonNullable<Portfolio["cover"]>): void }) {
  const own = (x: { owner?: string }) => !x.owner || x.owner === "Self";
  const policies = portfolio.holdings.reduce((s, h) => s + (h.bucket === "insurance" && own(h) ? h.sumAssured : 0), 0);
  const f = useFigures({ life: show(portfolio.cover?.life), years: String(portfolio.cover?.years ?? 10) }, { years: [0, 60] }, (n) => onSave(n));
  const loans = (portfolio.loans ?? []).filter(own);
  const owed = loans.reduce((s, l) => s + loanBalance(l, today), 0);
  const emis = loans.reduce((s, l) => s + (loanBalance(l, today) > 0 ? l.emi : 0), 0);
  const total = f.nums.life + policies;
  const spend = portfolio.monthlyExpenses ?? 0;
  const r = coverFacts(total, owed, emis, spend);
  return (
    <Card>
      <CardTitle>Cover Check</CardTitle>
      <CardDescription>What your family would have if your income stopped for good.</CardDescription>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{f.box("life", "Term life cover you hold (₹)", policies ? `Plus ${formatInr(policies)} from the policies you listed` : "Include cover from your employer, which ends with the job")}{f.box("years", "Years your family would need")}</div>
      {!spend ? <p className="mt-4 font-medium">Enter your monthly spending under Ready money to see the result.</p> : f.ok && (
        <div aria-live="polite">
          <p className="mt-5 text-muted-foreground">After clearing your loans, the cover pays for</p>
          <p className={cn("num mt-1 text-4xl font-semibold leading-none", r.years !== null && r.years < f.nums.years && "text-rose-700")}>{r.years === null ? "Everything entered" : `${r.years.toFixed(1)} years`}</p>
          <dl className="num mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
            <dt>Cover in all</dt><dd className="text-right font-medium">{formatInr(total)}</dd>
            <dt>Your loans, cleared first</dt><dd className="text-right font-medium">{formatInr(owed)}</dd>
            <dt>Family spending a month, without your EMIs</dt><dd className="text-right font-medium">{formatInr(r.spend)}</dd>
            <dt>{f.nums.years} years of that spending, plus the loans</dt><dd className="text-right font-semibold">{formatInr(r.spend * 12 * f.nums.years + owed)}</dd>
          </dl>
          {r.loansLeft > 0 && <p className="num mt-3 font-medium text-rose-700">The cover is {formatInr(r.loansLeft)} short of the loans alone.</p>}
        </div>
      )}
      <p className="mt-4 text-sm text-muted-foreground">Prices are kept as they are today, and your savings are not counted. Health cover is separate.</p>
    </Card>
  );
}

export function Retirement({ portfolio, analysis, onSave }: { portfolio: Portfolio; analysis: PortfolioAnalysis; onSave(r: NonNullable<Portfolio["retirement"]>): void }) {
  const p = portfolio.retirement;
  const typed = Boolean(p);
  const f = useFigures(
    { have: show(p?.have), save: show(p?.save), years: show(p?.years), spend: show(p?.spend ?? portfolio.monthlyExpenses), before: typed ? String(p!.before) : "", after: typed ? String(p!.after) : "" },
    { years: [0, 70], before: [-20, 30], after: [-20, 30] }, (n) => { if (f.v.before.trim() && f.v.after.trim()) onSave(n); },
  );
  const inflation = portfolio.settings.inflationPct;
  const ready = f.ok && f.v.before.trim() !== "" && f.v.after.trim() !== "" && f.nums.spend > 0 && f.nums.have + f.nums.save > 0;
  const r = ready ? retirement(f.nums, inflation) : null;
  const low = ready ? retirement({ ...f.nums, before: f.nums.before - 2, after: f.nums.after - 2 }, inflation) : null;
  const text = (x: { capped: boolean; lastsYears: number }) => (x.capped ? "over 70 years" : `${x.lastsYears.toFixed(1)} years`);
  return (
    <Card>
      <CardTitle>Retirement Check</CardTitle>
      <CardDescription>How long your money lasts at growth rates you choose. The site does not suggest one, because nobody knows it.</CardDescription>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {f.box("have", "Set aside for retirement now (₹)", `You listed ${formatInr(analysis.metrics.totalValueInr)} in all`)}
        {f.box("save", "Added each month until then (₹)")}
        {f.box("years", "Years until you stop working", "0 if you already have")}
        {f.box("spend", "Monthly spending then, in today's prices (₹)")}
        {f.box("before", "Growth a year until then (%)", "Your own guess, after tax")}
        {f.box("after", "Growth a year after that (%)", "Your own guess, after tax")}
      </div>
      {!r ? <p className="mt-4 text-sm font-medium">Fill in your savings, spending and both growth rates to see the result.</p> : (
        <div aria-live="polite">
          <p className="mt-5 text-muted-foreground">At those rates, the money lasts</p>
          <p className="num mt-1 text-4xl font-semibold leading-none">{text(r)}</p>
          <dl className="num mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
            <dt>Money when you stop working</dt><dd className="text-right font-medium">{formatInr(r.atStart)}</dd>
            <dt>What that is in today&apos;s prices</dt><dd className="text-right font-medium">{formatInr(r.inTodaysMoney)}</dd>
            <dt>Monthly spending by then, at {formatPct(inflation)} inflation</dt><dd className="text-right font-medium">{formatInr(r.spendThen)}</dd>
            <dt>If growth is 2 points lower each year</dt><dd className="text-right font-semibold">{text(low!)}</dd>
          </dl>
        </div>
      )}
      <p className="mt-4 text-sm text-muted-foreground">Spending rises with inflation throughout. Medical costs, pension and a home are not counted. Real years go up and down, and a bad start shortens this.</p>
    </Card>
  );
}

const yes = (n: number) => (n ? String(n) : "");
export function AdvanceTaxPlanner({ portfolio, today, onSave }: { portfolio: Portfolio; today: string; onSave(t: TaxInputs): void }) {
  const year = taxYearOf(today);
  // Figures typed for an earlier tax year are not carried over.
  const t = portfolio.advanceTax?.year === year ? portfolio.advanceTax : null;
  const [senior, setSenior] = useState(t?.senior ?? portfolio.advanceTax?.senior ?? false);
  const sold = reportFor(portfolio, year);
  const noted = sold.rows.length > 0;
  const typed = (t?.short ?? 0) + (t?.long ?? 0) + (t?.crypto ?? 0);
  const f = useFigures({ other: yes(t?.other ?? 0), dividends: yes(t?.dividends ?? 0), short: yes(t?.short ?? 0), long: yes(t?.long ?? 0), crypto: yes(t?.crypto ?? 0), tds: yes(t?.tds ?? 0), paid: yes(t?.paid ?? 0) }, {}, (n) => onSave({ ...n, year, senior }));
  const r = advanceTax(portfolio.holdings, portfolio.settings, { ...(f.ok ? f.nums : { other: 0, dividends: 0, short: 0, long: 0, crypto: 0, tds: 0, paid: 0 }), year, senior }, today, sold, owedBy(portfolio, year));
  const cut = f.nums.tds + (noted ? sold.crypto.tds : 0);
  const next = r.rows.find((x) => !x.past);
  const missed = r.rows.filter((x) => x.past).pop();
  const behind = missed ? missed.left : 0;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><CardTitle>Advance Tax Planner</CardTitle><CardDescription>Tax on your income outside salary, April {year} to March {year + 1}.</CardDescription></div>
        <Button variant="outline" size="sm" onClick={() => download("advance-tax-dates.ics", [toIcs(taxEvents(today), new Date())], "text/calendar;charset=utf-8")}><CalendarPlus />Add the next 4 due dates to calendar</Button>
      </div>
      <div className="mt-5 grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <div>
          <p className="num rounded-xl bg-muted p-4"><span className="font-semibold">{formatInr(r.interestTotal)}</span> interest this year, worked out from {r.interest.length ? `${r.interest.length} deposit${r.interest.length === 1 ? "" : "s"} you listed` : "your deposits. You have none listed"}.</p>
          {noted ? <p className="num mt-3 rounded-xl bg-muted p-4">Your sales come from <a href="#sold" className="font-semibold underline underline-offset-4">What I Sold</a>: <GainWords r={sold} /> Losses are set off.{typed > 0 && <span className="mt-1 block text-sm text-amber-800">The {formatInr(typed)} of gains you typed here earlier is no longer counted. Note those sales there too.</span>}</p> : <p className="mt-3 text-sm">Sold something? Note it in <a href="#sold" className="font-semibold underline underline-offset-4">What I Sold</a> and the gains fill themselves, or type the totals here.</p>}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {f.box("dividends", "Dividends (₹)", "Taxed at your slab")}{f.box("other", "Other income (₹)", "Rent, freelance profit")}
            {!noted && <>{f.box("short", "Gains on shares and equity funds sold within a year (₹)")}
            {f.box("long", "Gains on those held longer (₹)", "The first ₹1.25 lakh is tax-free")}
            {f.box("crypto", "Crypto gains (₹)", "Gains only. Losses cannot be set off")}</>}
            {f.box("tds", "TDS already cut on these (₹)", noted && sold.crypto.tds > 0 ? `Leave out crypto. ${formatInr(sold.crypto.tds)} is already counted from your sales` : "See Form 168 (once 26AS) on the tax site")}
            {f.box("paid", "Advance tax already paid (₹)")}
          </div>
          <Checkbox className="mt-4" label="I am 60 or older, with no business or professional income" checked={senior} onChange={(e) => { setSenior(e.target.checked); if (f.ok) onSave({ ...f.nums, year, senior: e.target.checked }); }} />
        </div>
        <div aria-live="polite">
          <dl className="num grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
            {r.parts.filter((p) => p.tax > 0).map((p) => <Fragment key={p.label}><dt>{p.label}</dt><dd className="text-right">{formatInr(p.tax)}</dd></Fragment>)}
            {cut > 0 && <><dt>TDS already cut</dt><dd className="text-right">-{formatInr(Math.min(cut, r.tax))}</dd></>}
            <dt className="border-t pt-2 font-semibold">Tax for the year, with cess</dt><dd className="border-t pt-2 text-right font-semibold">{formatInr(r.afterTds)}</dd>
          </dl>
          {!r.due ? <p className="mt-4 rounded-xl bg-emerald-100 p-4 text-emerald-900">{senior ? "No advance tax is due from residents aged 60 or above without business income. Any tax is paid with the return." : `Under ${exampleInr(ADVANCE_TAX_FROM_INR)}, so no advance tax is due on this. Any tax is paid with the return.`}</p> : (
            <>
              {behind > 0 && <p className="num mt-4 rounded-xl bg-amber-100 p-4 text-amber-950">{formatInr(behind)} was due by {formatDate(missed!.date)}. Interest of {DEFERRAL_PCT_A_MONTH}% a month can apply to late amounts. {noted ? "Sales after that date are not in this amount." : "Tax on a gain made after a due date can go with the next one."}</p>}
              {next && <p className="mt-4"><span className="text-muted-foreground">To pay by {formatDate(next.date)}</span><span className="num mt-1 block text-4xl font-semibold leading-none">{formatInr(next.left)}</span></p>}
              <table className="num mt-5 w-full text-left text-sm">
                <thead><tr className="border-b text-muted-foreground"><th scope="col" className="py-2 font-medium">Due by</th><th scope="col" className="py-2 text-right font-medium">Share</th><th scope="col" className="py-2 text-right font-medium">Total by then</th><th scope="col" className="py-2 text-right font-medium">Left to pay</th></tr></thead>
                <tbody className="divide-y">{r.rows.map((x) => <tr key={x.date} className={cn(x.past && "text-muted-foreground")}><th scope="row" className="py-2 font-medium">{formatDate(x.date)}</th><td className="py-2 text-right">{x.pct}%</td><td className="py-2 text-right">{formatInr(x.total)}</td><td className="py-2 text-right">{formatInr(x.left)}</td></tr>)}</tbody>
              </table>
            </>
          )}
          <p className="mt-4 text-sm text-muted-foreground">Your deposits only, not your family&apos;s. It assumes your employer already cuts the tax on your salary, and takes your {portfolio.settings.taxSlabPct}% slab. Surcharge and rebates are not included. Check with a tax professional before paying a large amount.</p>
        </div>
      </div>
    </Card>
  );
}

const breakable = (hs: readonly Holding[], today: string) => hs.filter((h): h is BankHolding => h.bucket === "bank" && h.schemeType === "FD" && h.startDate < today && h.maturityDate !== null && h.maturityDate > today);
interface PlanProps { portfolio: Portfolio; analysis: PortfolioAnalysis; today: string; initial?: string; onPatch(p: Partial<Portfolio>, message?: string): void }
const PLAN_TABS = [["ready", "Ready money"], ["loans", "Loans"], ["goals", "Goals"], ["retire", "Retirement"], ["mix", "My mix"], ["deposits", "Deposits"], ["tax", "Advance tax"], ["events", "Life events"], ["family", "Family file"]] as const;
export function Plan({ portfolio, analysis, today, initial = "ready", onPatch }: PlanProps) {
  const pair = "grid items-start gap-6 lg:grid-cols-2";
  return (
    <Tabs.Root defaultValue={initial}>
      <Tabs.List ref={showActiveTab} aria-label="Plan" className="relative flex gap-1 overflow-x-auto border-b">
        {PLAN_TABS.map(([v, l]) => <Tabs.Trigger key={v} value={v} className="-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-muted-foreground -outline-offset-2 data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-foreground">{l}</Tabs.Trigger>)}
      </Tabs.List>
      <Tabs.Content value="ready" className="pt-6"><div className={pair}><EmergencyMonths key={portfolio.monthlyExpenses ?? "none"} analysis={analysis} monthly={portfolio.monthlyExpenses} onSave={(monthlyExpenses) => onPatch({ monthlyExpenses })} /><CoverCheck portfolio={portfolio} today={today} onSave={(cover) => onPatch({ cover })} /></div></Tabs.Content>
      <Tabs.Content value="loans" className="pt-6"><div className={pair}><Loans loans={portfolio.loans ?? []} today={today} onChange={(loans, m) => onPatch({ loans }, m)} /><div className="space-y-6"><Prepay loans={portfolio.loans ?? []} today={today} /><LoanOrDeposit holdings={portfolio.holdings} analysis={analysis} loans={portfolio.loans ?? []} today={today} /></div></div></Tabs.Content>
      <Tabs.Content value="goals" className="pt-6"><div className={pair}><Goals goals={portfolio.goals ?? []} analysis={analysis} settings={portfolio.settings} today={today} onChange={(goals, m) => onPatch({ goals }, m)} /><LifeLine portfolio={portfolio} analysis={analysis} today={today} /></div></Tabs.Content>
      <Tabs.Content value="retire" className="space-y-6 pt-6"><div className={pair}><Retirement portfolio={portfolio} analysis={analysis} onSave={(r) => onPatch({ retirement: r })} /><Buckets key={portfolio.buckets ? "saved" : JSON.stringify(portfolio.retirement ?? null)} portfolio={portfolio} onSave={(buckets) => onPatch({ buckets })} /></div><BadYear key={JSON.stringify(portfolio.retirement ?? null)} portfolio={portfolio} /></Tabs.Content>
      <Tabs.Content value="mix" className="pt-6"><TargetMix portfolio={portfolio} analysis={analysis} onSave={(target) => onPatch({ target })} /></Tabs.Content>
      <Tabs.Content value="deposits" className="space-y-6 pt-6"><Card><CardTitle>Break This FD?</CardTitle><CardDescription>The penalty for leaving early against the gain from a better rate.</CardDescription><div className="mt-5"><BreakTool today={today} deposits={breakable(portfolio.holdings, today)} slab={portfolio.settings.taxSlabPct} money={formatInr} /></div></Card><Card><CardTitle>FD Ladder</CardTitle><CardDescription>Several deposits that end one after another, so some money is always near.</CardDescription><div className="mt-5"><LadderTool today={today} slab={portfolio.settings.taxSlabPct} money={formatInr} /></div></Card></Tabs.Content>
      <Tabs.Content value="tax" className="pt-6"><AdvanceTaxPlanner portfolio={portfolio} today={today} onSave={(advance) => onPatch({ advanceTax: advance })} /></Tabs.Content>
      <Tabs.Content value="events" className="pt-6"><LifeEvents portfolio={portfolio} analysis={analysis} today={today} onPatch={onPatch} /></Tabs.Content>
      <Tabs.Content value="family" className="pt-6"><FamilyFile portfolio={portfolio} analysis={analysis} today={today} onSave={(where) => onPatch({ where })} /></Tabs.Content>
    </Tabs.Root>
  );
}
