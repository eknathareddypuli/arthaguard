"use client";
import { Check, Copy, ExternalLink, TriangleAlert } from "lucide-react";
import { Tabs } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { emiOf } from "@/lib/everyday";
import { monthsBetween } from "@/lib/dates";
import { exampleInr, formatDate } from "@/lib/format";
import { beforePrepaying, closeSooner, LENDER_QUESTIONS, lenderLetter, moveLoan, payInOrder, payOff, RBI_LOAN_RULES, saved, shorterOrSmaller, spareMoney, type Order, type Paid } from "@/lib/loans";
import { loanBalance } from "@/lib/money";
import type { Loan, Portfolio, PortfolioAnalysis } from "@/lib/types";
import { Big, Row, Rows, span, Split, useBoxes } from "../pages/parts";
import { showActiveTab } from "./shared";

type Money = (n: number) => string;
interface One { loan: Loan; owed: number; now: Paid; money: Money; today: string }
const good = (...xs: number[]) => xs.every((x) => x >= 0 && x <= 1e11);
const Note = ({ children }: { children: ReactNode }) => <p className="mt-4 text-sm text-muted-foreground">{children}</p>;
const H = ({ title, children }: { title: string; children: ReactNode }) => <div className="mb-5"><h3 className="text-lg font-semibold">{title}</h3><p className="text-muted-foreground">{children}</p></div>;

/** What is owed at the end of each year, as it is and with the plan. */
function TwoBalances({ now, then, money }: { now: Paid; then: Paid; money: Money }) {
  const years = Math.max(now.yearly.length, then.yearly.length) - 1;
  const [w, h] = [600, 150];
  const top = now.yearly[0] || 1;
  const path = (p: Paid) => p.yearly.map((v, i) => { const m = Math.min(i * 12, p.months ?? 600); return `${i ? "L" : "M"}${((m / (years * 12)) * w).toFixed(1)} ${(h - (v / top) * h).toFixed(1)}`; }).join("");
  return (
    <figure className="mt-5">
      <svg role="img" aria-label={`What you owe, year by year. As it is, it reaches zero in ${span(now.months ?? 0)}. With this plan, in ${span(then.months ?? 0)}.`} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-36 w-full overflow-visible border-b">
        <path d={path(now)} fill="none" stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
        <path d={path(then)} fill="none" stroke="var(--ring)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-1.5 text-sm text-muted-foreground"><span className="flex justify-between"><span>Today</span><span>{years} years</span></span><span className="mt-1 flex flex-wrap gap-x-5"><span><span aria-hidden className="mr-1.5 inline-block w-5 border-t-2 border-dashed border-muted-foreground align-middle" />As it is</span><span><span aria-hidden className="mr-1.5 inline-block w-5 border-t-2 border-ring align-middle" />With this plan</span></span></figcaption>
      <details className="mt-3 text-sm"><summary className="w-fit underline decoration-slate-400 underline-offset-4">Year by year</summary>
        <table className="mt-2 w-full"><thead><tr className="border-b text-muted-foreground"><th scope="col" className="py-1 text-left font-medium">After</th><th scope="col" className="py-1 text-right font-medium">As it is</th><th scope="col" className="py-1 text-right font-medium">With this plan</th></tr></thead>
          <tbody>{Array.from({ length: years }, (_, i) => i + 1).map((y) => <tr key={y}><th scope="row" className="py-1 text-left font-normal">{y} year{y === 1 ? "" : "s"}</th><td className="py-1 text-right">{money(now.yearly[y] ?? 0)}</td><td className="py-1 text-right">{money(then.yearly[y] ?? 0)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

function Sooner({ loan, money, today, spare }: One & { spare: number }) {
  const tips = closeSooner(loan, today, spare, money);
  const most = tips[0]?.interest ?? 1;
  return (
    <>
      <H title="Close It Sooner">Each line is this loan with one change and nothing else. The largest saving of interest comes first.</H>
      {tips.length === 0 ? <p>This loan is too close to its end for any of these to matter.</p> : (
        <ol className="divide-y border-y">{tips.map((t) => (
          <li key={t.id} className="num grid gap-x-8 gap-y-2 py-4 md:grid-cols-[minmax(0,1fr)_20rem]">
            <div><p className="font-semibold">{t.title}</p><p className="text-sm text-muted-foreground">{t.detail}</p></div>
            <div><p className="flex justify-between gap-3"><span>{span(t.months)} sooner</span><span className="font-semibold">{money(t.interest)} saved</span></p><div aria-hidden className="mt-1.5 h-2.5 rounded-full bg-ring" style={{ width: `${Math.max(2, (t.interest / most) * 100)}%` }} /></div>
          </li>
        ))}</ol>
      )}
      <Note>Worked out at the same rate throughout. A floating rate changes, and the figures change with it.</Note>
    </>
  );
}

function Prepayment({ owed, loan, now, money, today }: One) {
  const f = useBoxes({ extra: "2000", yearly: "", step: "", once: "", on: "", charge: "" }, "lp");
  const [extra, yearly, step, once, charge] = (["extra", "yearly", "step", "once", "charge"] as const).map(f.n);
  const after = f.v.on ? monthsBetween(today, f.v.on) : 0;
  const ok = good(extra, yearly, once) && step >= 0 && step <= 50 && charge >= 0 && charge <= 20;
  const then = ok ? payOff(owed, loan.ratePct, loan.emi, { extra, yearly, stepPct: step, once, onceAfter: Math.max(0, after), chargePct: charge }) : null;
  const s = then && saved(now, then);
  return (
    <>
      <H title="Prepayment Calculator">Fill in only what you might do. Empty boxes count as nothing.</H>
      <Split left={<>
        {f.box("extra", "Extra every month (₹)")}{f.box("yearly", "Extra once a year (₹)", "Such as a bonus")}
        {f.box("step", "Raise the EMI each year by (%)")}{f.box("charge", "Charge for paying early (%)", "None on most floating-rate loans to people")}
        {f.box("once", "One large payment (₹)")}<Field id="lp-on" label="Date of that payment" hint="Empty means now">{(a) => <Input {...a} type="date" min={today} value={f.v.on} onChange={(e) => f.set("on", e.target.value)} />}</Field>
      </>} right={!then || !s ? <p>Check the figures. The yearly rise can be up to 50%, and the charge up to 20%.</p> : <>
        <Big label="The loan ends">{then.months === 0 ? "Today" : s.months === 0 ? "On the same date" : `${span(s.months)} sooner`}</Big>
        <Rows><Row k="Interest still to pay, as it is" v={money(now.interest)} /><Row k="With this plan" v={money(then.interest)} />{then.charges > 0 && <Row k="Charges for paying early" v={money(then.charges)} />}<Row k={s.interest < 0 ? "Costs you more" : "You save"} v={money(Math.abs(s.interest))} strong /><Row k="Paid early, in all" v={money(then.early)} /></Rows>
        <TwoBalances now={now} then={then} money={money} />
      </>} />
      <Note>Money paid into a loan cannot be taken back for an emergency.</Note>
    </>
  );
}

function FinishBy({ owed, loan, now, money, today }: One) {
  const half = Math.max(1, Math.round(now.months! / 24));
  const [year, m, d] = today.split("-");
  const [on, setOn] = useState(`${Number(year) + half}-${m}-${d === "29" && m === "02" ? "28" : d}`);
  const months = on ? monthsBetween(today, on) : 0;
  const need = months > 0 ? emiOf(owed, loan.ratePct, months) : 0;
  const more = need - loan.emi;
  return (
    <>
      <H title="Finish By">Pick the date you want to be free of this loan.</H>
      <Split left={<Field id="lf-on" label="End the loan by">{(a) => <Input {...a} type="date" min={today} value={on} onChange={(e) => setOn(e.target.value)} />}</Field>} right={months <= 0 ? <p>Choose a date at least a month from now.</p> : more <= 0 ? <p>Your present EMI already ends it before then, in {span(now.months!)}.</p> : <>
        <Big label={`EMI needed to end it by ${formatDate(on)}`}>{money(need)}</Big>
        <Rows><Row k="More than now, each month" v={money(more)} strong /><Row k="Interest saved" v={money(Math.max(0, now.interest - (need * months - owed)))} /><Row k="Ends sooner by" v={span(now.months! - months)} /></Rows>
      </>} />
    </>
  );
}

function TwoWays({ owed, loan, money }: One) {
  const f = useBoxes({ part: String(Math.round(owed / 10 / 1000) * 1000 || 1000) }, "lt");
  const part = f.n("part");
  const r = good(part) && part > 0 ? shorterOrSmaller(owed, loan.ratePct, loan.emi, part) : null;
  const gap = r ? r.smaller.interest - r.shorter.interest : 0;
  return (
    <>
      <H title="Shorter Loan or Smaller EMI?">After a part payment, lenders can do either. Some lower the EMI unless told otherwise.</H>
      <Split left={f.box("part", "Part payment (₹)")} right={!r ? <p>Enter the amount you might pay.</p> : part >= owed ? <p>This clears the loan.</p> : <>
        <table className="w-full"><thead><tr className="border-b text-sm text-muted-foreground"><th scope="col" className="py-1.5 text-left font-medium"><span className="sr-only">Line</span></th><th scope="col" className="py-1.5 text-right font-medium">Shorter loan</th><th scope="col" className="py-1.5 pl-3 text-right font-medium">Smaller EMI</th></tr></thead>
          <tbody>{([["EMI", money(loan.emi), money(r.smaller.emi)], ["Time left", span(r.shorter.months!), span(r.smaller.months)], ["Interest to pay", money(r.shorter.interest), money(r.smaller.interest)], ["Interest saved", money(r.now.interest - r.shorter.interest), money(r.now.interest - r.smaller.interest)]] as const).map(([k, a, b]) => <tr key={k} className="border-b last:border-0"><th scope="row" className="py-2 text-left font-normal">{k}</th><td className="py-2 text-right font-medium">{a}</td><td className="py-2 pl-3 text-right font-medium">{b}</td></tr>)}</tbody></table>
        <p className="mt-4">The shorter loan costs <b>{money(gap)}</b> less interest. The smaller EMI leaves <b>{money(loan.emi - r.smaller.emi)}</b> free each month.</p>
      </>} />
    </>
  );
}

function WhichFirst({ loans, today, money }: { loans: readonly Loan[]; today: string; money: Money }) {
  const f = useBoxes({ extra: "5000" }, "lw");
  const open = loans.map((l) => ({ id: l.id, name: l.name, owed: loanBalance(l, today), ratePct: l.ratePct, emi: l.emi })).filter((l) => l.owed > 0);
  const extra = f.n("extra");
  const run = open.length > 1 && good(extra) ? ([payInOrder(open, extra, "rate"), payInOrder(open, extra, "size")] as const) : null;
  const same = run && run[0].cleared.map((x) => x.id).join() === run[1].cleared.map((x) => x.id).join() && Math.abs(run[0].interest - run[1].interest) < 1;
  const col = (title: string, why: string, o: Order) => (
    <div className="num min-w-0 rounded-xl bg-muted p-5"><h4 className="font-semibold">{title}</h4><p className="text-sm text-muted-foreground">{why}</p>
      {o.months === null ? <p className="mt-3">These payments do not clear every loan within 50 years.</p> : <><Rows><Row k="Interest in all" v={money(o.interest)} strong /><Row k="All clear in" v={span(o.months)} /><Row k="First loan gone in" v={span(o.cleared[0].month)} /></Rows><ol className="mt-4 list-decimal space-y-1 pl-5 text-sm">{o.cleared.map((c) => <li key={c.id}>{c.name}, after {span(c.month)}</li>)}</ol></>}</div>
  );
  return (
    <>
      <H title="Which Loan First?">Every EMI is still paid. The extra goes to one loan at a time, and what a finished loan frees up goes to the next.</H>
      {!run ? <p>{open.length > 1 ? "Enter the extra amount." : "This needs two or more loans that are still open."}</p> : <>
        <div className="max-w-xs">{f.box("extra", "Extra for all loans, each month (₹)")}</div>
        <div aria-live="polite" className="mt-5 grid gap-4 md:grid-cols-2">{col("Highest rate first", "Least interest", run[0])}{col("Smallest loan first", "The first loan often ends earlier", run[1])}</div>
        {run[0].months !== null && run[1].months !== null && <p className="mt-4">{same ? "Both orders come out the same here." : run[1].interest - run[0].interest < 1 ? "The two cost the same here." : <>Highest rate first costs <b>{money(run[1].interest - run[0].interest)}</b> less. Some people stay with the other one, because seeing a loan end keeps them going.</>}</p>}
      </>}
    </>
  );
}

function MoveIt({ owed, loan, now, money }: One) {
  const f = useBoxes({ rate: String(Math.max(0.1, Math.round((loan.ratePct - 0.5) * 100) / 100)), fee: "10000", other: "10000", leave: "" }, "lm");
  const [rate, fee, other, leave] = (["rate", "fee", "other", "leave"] as const).map(f.n);
  const costs = fee + other + leave;
  const r = rate > 0 && rate <= 50 && good(fee, other, leave) ? moveLoan(owed, loan.ratePct, loan.emi, rate, costs) : null;
  const say = (n: number) => `${n < 0 ? "-" : ""}${money(Math.abs(n))}`;
  return (
    <>
      <H title="Move the Loan?">What a lower rate saves at another lender, after every cost of getting there.</H>
      <Split left={<>
        {f.box("rate", "New rate (% a year)", `Now ${loan.ratePct}%`)}{f.box("fee", "New lender's fee, with GST (₹)")}
        {f.box("other", "Stamp duty, legal, valuation (₹)", "Differs by state. Ask for the full list")}{f.box("leave", "Charge to leave the old lender (₹)", "None on most floating-rate loans to people")}
      </>} right={!r ? <p>Enter the new rate.</p> : rate >= loan.ratePct ? <p>The new rate is not lower, so moving only adds costs.</p> : <>
        <Big label={r.sameGain! < 0 ? "Moving costs you" : "Saved over the whole loan, same EMI"}>{money(Math.abs(r.sameGain!))}</Big>
        <Rows><Row k="Costs of moving" v={money(costs)} /><Row k="Ends sooner by, same EMI" v={span(now.months! - r.same.months!)} /><Row k="Or keep the end date, EMI falls to" v={money(r.lowerEmi)} /><Row k="Saved that way, after costs" v={say(r.lowerGain)} /><Row k="Costs are earned back in" v={r.back === null ? "Never" : span(Math.max(1, r.back))} strong /></Rows>
      </>} />
      <Note>The same cut from your present lender usually costs far less than moving. If the new loan starts again at 20 years, the saving can vanish, so compare over the months you have left.</Note>
    </>
  );
}

function AskLender({ loan, today }: One) {
  const [floating, setFloating] = useState(true);
  const [done, setDone] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const text = lenderLetter({ name: loan.id === "typed" ? "loan" : loan.kind.toLowerCase(), ratePct: loan.ratePct, floating, date: formatDate(today) });
  const copy = async () => { area.current?.select(); try { await navigator.clipboard.writeText(text); setDone(true); } catch { setDone(false); } };
  return (
    <>
      <H title="Ask Your Lender">Six questions for the call, and a letter for a written answer.</H>
      <div className="grid gap-8 lg:grid-cols-2">
        <div><h4 className="font-semibold">Ask these</h4><ol className="mt-2 list-decimal space-y-2 pl-5">{LENDER_QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ol>
          <h4 className="mt-6 font-semibold">What the RBI says</h4><ul className="mt-2 space-y-3">{RBI_LOAN_RULES.map((r) => <li key={r.href} className="flex gap-2.5"><Check aria-hidden className="mt-1 size-4 shrink-0 text-emerald-700" /><span>{r.text} {r.note && <span className="text-muted-foreground">{r.note} </span>}<a href={r.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline decoration-slate-400 underline-offset-4">RBI<ExternalLink aria-hidden className="size-3.5" /><span className="sr-only"> (opens in a new tab)</span></a></span></li>)}</ul></div>
        <div><Field id="ll-k" label="My rate is">{(a) => <Select {...a} value={floating ? "y" : "n"} onChange={(e) => { setFloating(e.target.value === "y"); setDone(false); }}><option value="y">Floating, it changes with the market</option><option value="n">Fixed</option></Select>}</Field>
          <label htmlFor="ll-t" className="mt-4 block font-medium">Letter</label><textarea id="ll-t" ref={area} readOnly value={text} rows={16} className="mt-1 w-full rounded-lg border border-input bg-card p-3 text-sm" />
          <Button className="mt-2" onClick={() => void copy()}>{done ? <Check /> : <Copy />}{done ? "Copied" : "Copy the letter"}</Button><p className="mt-2 text-sm text-muted-foreground">Add your name and account number after copying it, not here.</p></div>
      </div>
    </>
  );
}

const TABS = [["sooner", "Close it sooner"], ["prepay", "Prepayment"], ["finish", "Finish by"], ["part", "Shorter or smaller"], ["first", "Which first"], ["move", "Cost of moving"], ["ask", "Ask your lender"]] as const;
export interface LoanToolsProps { today: string; portfolio?: Portfolio; analysis?: PortfolioAnalysis; initial?: string; money?: Money }
export function LoanTools({ today, portfolio, analysis, initial, money = exampleInr }: LoanToolsProps) {
  const mine = (portfolio?.loans ?? []).filter((l) => loanBalance(l, today) > 0);
  const [id, setId] = useState(mine.find((l) => l.kind === "Home loan" && l.emi > 0)?.id ?? mine.find((l) => l.emi > 0)?.id ?? "typed");
  const f = useBoxes({ owed: "3000000", rate: "9", emi: "26992" }, "lo");
  const picked = mine.find((l) => l.id === id);
  const typed: Loan = { id: "typed", kind: "Home loan", name: "This loan", outstanding: f.n("owed"), asOf: today, ratePct: f.n("rate"), emi: f.n("emi") };
  const loan = picked ?? typed;
  const fine = [loan.outstanding, loan.ratePct, loan.emi].every((x) => Number.isFinite(x)) && loan.outstanding > 0 && loan.outstanding <= 1e11 && loan.ratePct > 0 && loan.ratePct <= 60 && loan.emi > 0;
  const owed = fine ? loanBalance(loan, today) : 0;
  const now = fine ? payOff(owed, loan.ratePct, loan.emi) : null;
  const one: One | null = now && now.months !== null ? { loan, owed, now, money, today } : null;
  const first = picked && portfolio && analysis ? beforePrepaying(picked, portfolio, analysis, today) : [];
  const tabs = TABS.filter(([v]) => v !== "first" || portfolio);
  const start = tabs.some(([v]) => v === initial) ? initial : "sooner";
  // A link to one tool lands on it, not at the top of the Loans tab.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (initial) box.current?.scrollIntoView({ block: "start" }); }, [initial]);
  const key = `${loan.id}-${loan.outstanding}-${loan.ratePct}-${loan.emi}`;
  const need = <p>{!fine ? "Enter what you owe, the rate and the EMI." : "This EMI does not cover the interest, so the loan never ends. Check the three figures."}</p>;
  return (
    <div ref={box} className="scroll-mt-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {mine.length > 0 && <Field id="lo-pick" label="Loan">{(a) => <Select {...a} value={picked ? id : "typed"} onChange={(e) => setId(e.target.value)}>{mine.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}<option value="typed">Type in another</option></Select>}</Field>}
        {!picked && <>{f.box("owed", "Still owed (₹)", "From the latest statement")}{f.box("rate", "Rate (% a year)")}{f.box("emi", "EMI (₹)")}</>}
        {picked && one && <p className="num self-end pb-2 text-muted-foreground sm:col-span-1 lg:col-span-3">{money(owed)} owed at {loan.ratePct}%, EMI {money(loan.emi)}. As it is, it ends in {span(now!.months!)} with {money(now!.interest)} of interest to come.</p>}
      </div>
      {!picked && one && <p className="num mt-3 text-muted-foreground">As it is, it ends in {span(now!.months!)} with {money(now!.interest)} of interest to come.</p>}
      {first.length > 0 && <ul className="mt-4 space-y-2 rounded-xl bg-amber-100 px-4 py-3 text-amber-950">{first.map((x) => <li key={x} className="flex gap-2.5"><TriangleAlert aria-hidden className="mt-1 size-4 shrink-0" />{x}</li>)}</ul>}
      <Tabs.Root defaultValue={start} className="mt-6">
        <Tabs.List ref={showActiveTab} aria-label="Loan tools" className="relative flex gap-2 overflow-x-auto p-1 -mx-1">{tabs.map(([v, l]) => <Tabs.Trigger key={v} value={v} className="min-h-10 whitespace-nowrap rounded-full border bg-card px-4 text-sm data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:font-semibold data-[state=active]:text-primary-foreground">{l}</Tabs.Trigger>)}</Tabs.List>
        <Tabs.Content value="sooner" className="pt-6">{one ? <Sooner {...one} spare={picked && portfolio && analysis ? spareMoney(portfolio, analysis) : 0} /> : need}</Tabs.Content>
        <Tabs.Content value="prepay" className="pt-6">{one ? <Prepayment {...one} /> : need}</Tabs.Content>
        <Tabs.Content value="finish" className="pt-6">{one ? <FinishBy key={key} {...one} /> : need}</Tabs.Content>
        <Tabs.Content value="part" className="pt-6">{one ? <TwoWays key={key} {...one} /> : need}</Tabs.Content>
        {portfolio && <Tabs.Content value="first" className="pt-6"><WhichFirst loans={mine} today={today} money={money} /></Tabs.Content>}
        <Tabs.Content value="move" className="pt-6">{one ? <MoveIt key={key} {...one} /> : need}</Tabs.Content>
        <Tabs.Content value="ask" className="pt-6">{one ? <AskLender {...one} /> : need}</Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
