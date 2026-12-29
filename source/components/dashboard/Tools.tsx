"use client";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Checkbox, Field, Input } from "@/components/ui/field";
import { interestInYear, taxYearName, taxYearOf } from "@/lib/advanceTax";
import { BUDGET, touchesOf } from "@/lib/budget";
import { emiOf } from "@/lib/everyday";
import { afford } from "@/lib/everyday";
import { formatDate, formatInr, formatPct } from "@/lib/format";
import { EMERGENCY_MONTHS, linkedGoals } from "@/lib/money";
import { ownerOf } from "@/lib/mathEngine";
import { gainTax, openGains } from "@/lib/rhythm";
import { TAX_RULES } from "@/lib/taxRules";
import type { BankHolding, Portfolio, PortfolioAnalysis } from "@/lib/types";
import { cn } from "@/lib/utils";
import { reportFor } from "@/lib/sales";
import { GainWords } from "./Sold";

const GROUPS: { name: string; tools: [string, string, string][] }[] = [
  { name: "Before you spend", tools: [["#afford", "Can I Afford This?", "What a purchase does to your ready money."], ["no-cost-emi/", "EMI or Cash", "The real cost behind a no-cost EMI."], ["credit-card-cost/", "Credit Card Cost", "What paying only the minimum adds up to."], ["gold-bill-check/", "Gold Before You Buy", "Check a jeweller's bill line by line."], ["rent-or-buy/", "Rent or Buy", "How much prices must rise for buying to win."]] },
  { name: "Before you invest", tools: [["#compare", "Compare", "Leaving one holding for another, with every cost."], ["#fit", "Find what fits", "Kinds of investment that suit a goal."], ["fd-after-tax/", "FD after tax", "What a deposit leaves you."], ["lic-policy-return/", "LIC policy return", "The yearly return inside a quote."], ["scam-check/", "Scam check", "Seven warning signs, then where to verify."]] },
  { name: "Loans", tools: [["#plan/loans/sooner", "Close It Sooner", "Ways to end your own loan early, largest saving first."], ["#plan/loans/prepay", "Prepayment Calculator", "Extra monthly, yearly or once, with the balance year by year."], ["#plan/loans/finish", "Finish By", "Pick the end date and see the EMI it needs."], ["#plan/loans/part", "Shorter Loan or Smaller EMI?", "Both choices after a part payment."], ["#plan/loans/first", "Which Loan First?", "Highest rate or smallest loan, for several loans."], ["#plan/loans/move", "Move the Loan?", "A lower rate, less every cost of moving."], ["#plan/loans/ask", "Ask Your Lender", "Questions, a letter and the RBI rules."], ["home-loan-prepayment/", "Home loan page to share", "The same loan tools, with no portfolio needed."]] },
  { name: "Savings and deposits", tools: [["#calc/gap", "Fill the Gap", "The monthly saving that completes your emergency money."], ["#calc/idle", "Idle Money", "What a low-interest balance costs in a year."], ["#plan/deposits", "Break This FD?", "The penalty against the better rate, for your own deposits."], ["fd-ladder/", "FD Ladder", "One sum, with part of it free every year."]] },
  { name: "What you own", tools: [["#calc/sip", "SIP Step-Up", "A rising monthly amount against a flat one."], ["#calc/policy", "Keep, Stop or Surrender?", "Three ways to go on with a savings policy."], ["#calc/halves", "What If It Halves?", "One share falls. See what it does to everything."], ["#calc/gold", "Jewellery or Gold Fund?", "The cost of each, and the gold price it needs."], ["#calc/coin", "After-Tax Sale", "What one crypto sale leaves you."]] },
  { name: "Plan ahead", tools: [["#calc/waiting", "Cost of Waiting", "What a later start adds each month."], ["#calc/levers", "Which Change Helps Most?", "Work longer, save more or spend less."], ["#plan/mix", "My Target Mix", "How far you have moved from the split you chose."], ["#plan/goals", "My Life on One Line", "Goals, loans and deposits in the order they come."], ["#plan/retire", "Retirement Buckets", "Money split by when it will be spent."], ["#plan/retire", "Retiring in a Bad Year", "Your plan, dropped into the real past."]] },
  { name: "For the family", tools: [["health-policy-check/", "Health Policy Check", "Ten questions to ask the policy you have."], ["find-lost-money/", "Find Lost Money", "Official searches for old deposits, shares, PF and policies."], ["#plan/family", "Family File", "What exists and where the papers are, printed."]] },
  { name: "Tax and seasons", tools: [["#sold", "What I Sold", "Gains report, tax-free room, crypto sheet and a pack for your CA."], ["old-or-new-regime/", "Old or New Regime", "Your tax both ways."], ["#calc/deductions", "Deductions Left This Year", "Old-regime limits you have not used yet."], ["#plan/tax", "Advance Tax Planner", "What is due, and when."], ["#return", "Return Filing Helper", "The papers your own holdings call for."], ["#budget", "Budget Day", "Which rules touch what you own."], ["#year", "Year in Money", "The tax year on one page."]] },
];
export function Tools() {
  return (
    <div className="space-y-8">
      <div><h2 className="wide text-3xl sm:text-4xl">Tools</h2><p className="mt-2 text-muted-foreground">Each answers one question. Nothing you type in them is sent anywhere.</p></div>
      {GROUPS.map((g) => (
        <section key={g.name} aria-labelledby={`tg-${g.name}`}>
          <h3 id={`tg-${g.name}`} className="text-lg font-semibold">{g.name}</h3>
          <ul className="mt-2 grid gap-x-10 border-t sm:grid-cols-2 lg:grid-cols-3">{g.tools.map(([href, name, what]) => <li key={name} className="border-b"><a href={href} className="group block py-4"><span className="font-semibold underline decoration-slate-400 underline-offset-4 group-hover:decoration-current">{name}</span><span className="mt-0.5 block text-muted-foreground">{what}</span></a></li>)}</ul>
        </section>
      ))}
    </div>
  );
}
const Back = () => <a href="#tools" className="inline-flex items-center gap-1.5 font-medium underline decoration-slate-400 underline-offset-4"><ArrowLeft aria-hidden className="size-4" />Tools</a>;
const num = (s: string) => (s.trim() === "" ? 0 : Number(s.replace(/[₹,\s%]/g, "")));

interface Props { portfolio: Portfolio; analysis: PortfolioAnalysis; today: string }
export function Afford({ portfolio, analysis }: Props) {
  const [v, setV] = useState({ price: "80000", rate: "", months: "12", spend: portfolio.monthlyExpenses ? String(portfolio.monthlyExpenses) : "" });
  const box = (k: keyof typeof v, label: string, hint?: string) => <Field id={`af-${k}`} label={label} hint={hint} error={num(v[k]) >= 0 ? undefined : "Enter a number"}>{(a) => <Input {...a} inputMode="decimal" autoComplete="off" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>;
  const [price, rate, months, spend] = [v.price, v.rate, v.months, v.spend].map(num);
  const ready = (analysis.metrics.totalValueInr * analysis.metrics.liquidEmergencyPct) / 100;
  const ok = price > 0 && spend > 0 && months >= 1 && months <= 360 && rate >= 0 && rate <= 60;
  const hasRate = v.rate.trim() !== "";
  const r = ok ? afford({ price, ready, spend, emi: hasRate ? emiOf(price, rate, Math.round(months)) : 0, months: Math.round(months) }) : null;
  const goals = linkedGoals(portfolio.goals, analysis).filter((g) => g.saved > 0);
  const m = (n: number | null, was?: number | null) => <span className={cn(n !== null && n < EMERGENCY_MONTHS.thin && "text-rose-700", was === undefined && "")}>{n === null ? "" : `${n.toFixed(1)} months`}</span>;
  return (
    <div className="space-y-4">
      <Back />
      <Card>
        <h2 className="wide text-3xl">Can I afford this?</h2>
        <CardDescription className="text-base">It shows what the purchase does to your cushion. Whether it is worth it is yours to say.</CardDescription>
        <div className="mt-5 grid gap-8 lg:grid-cols-2">
          <div className="grid content-start gap-4 sm:grid-cols-2">{box("price", "Price (₹)")}{box("spend", "Your spending in a normal month (₹)")}{box("rate", "Loan or EMI rate (% a year)", "Leave empty if you would pay cash")}{box("months", "EMI for (months)")}</div>
          <div aria-live="polite" className="rounded-xl bg-muted p-5">
            {!r ? <p>Enter a price and your monthly spending.</p> : (
              <div className="num">
                <p className="text-muted-foreground">Ready money today covers</p><p className="text-2xl font-semibold">{m(r.before)}</p>
                <p className="mt-4 text-muted-foreground">After paying cash</p>
                {r.short > 0 ? <p className="text-2xl font-semibold text-rose-700">{formatInr(r.short)} short</p> : <p className="text-2xl font-semibold">{m(r.byCash)}</p>}
                {hasRate && <><p className="mt-4 text-muted-foreground">With an EMI of {formatInr(r.newSpend - spend)}</p><p className="text-2xl font-semibold">{m(r.byEmi)}</p><p className="mt-1 text-sm">Your month goes from {formatInr(spend)} to {formatInr(r.newSpend)}, and it costs {formatInr(Math.max(0, r.extra))} more in all.</p></>}
                <p className="mt-4 border-t pt-4">The price equals {r.monthsOfSpending!.toFixed(1)} months of your spending{goals[0] ? `, or ${formatPct((price / goals[0].saved) * 100, 0)} of what you have set aside for ${goals[0].name}` : ""}.</p>
              </div>
            )}
          </div>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">Ready money is {formatInr(ready)}: savings, deposits that mature within 30 days, and debt funds. Red means under {EMERGENCY_MONTHS.thin} months.</p>
      </Card>
    </div>
  );
}

const RULES: [string, string, string][] = [
  ["deposits", "Interest on deposits", "Taxed at your slab every year. Insured to ₹5 lakh per person at each bank."],
  ["government schemes", "Government schemes", "PPF and Sukanya are tax-free. NSC, SCSS, KVP, MIS and RBI bonds are taxed at your slab."],
  ["funds", "Equity funds", "20% within a year. After that 12.5% above ₹1.25 lakh a year. Debt funds bought from April 2023 are taxed at your slab."],
  ["shares", "Shares", "Same as equity funds, and the ₹1.25 lakh is shared with them. Dividends are taxed at your slab."],
  ["crypto", "Crypto", "30% on gains, 1% TDS on sales, and no set-off for losses."],
  ["gold", "Gold", "Jewellery and coins: your slab for two years, then 12.5%. Gold funds: one year, then 12.5%."],
  ["insurance", "Policies", "Usually tax-free within the premium limits."],
  ["retirement", "EPF and NPS", "EPF is tax-free on your own contributions up to ₹2.5 lakh a year. 60% of NPS is tax-free at the end."],
  ["home loan", "Home loan", "The interest deduction on a home you live in applies only under the old regime."],
];
export function BudgetDay({ portfolio, analysis, today }: Props) {
  const mine = touchesOf(portfolio);
  const g = openGains(portfolio, analysis, today);
  const now = { shortPct: TAX_RULES.equity.shortTermPct, longPct: TAX_RULES.equity.longTermPct, exempt: TAX_RULES.equity.annualExemptionInr };
  const [v, setV] = useState({ shortPct: String(now.shortPct), longPct: String(now.longPct), exempt: String(now.exempt) });
  const [all, setAll] = useState(false);
  const t = { shortPct: num(v.shortPct), longPct: num(v.longPct), exempt: num(v.exempt) };
  const ok = t.shortPct >= 0 && t.shortPct <= 60 && t.longPct >= 0 && t.longPct <= 60 && t.exempt >= 0;
  const [a, b] = [gainTax(g, now), ok ? gainTax(g, t) : 0];
  const box = (k: keyof typeof v, label: string) => <Field id={`bd-${k}`} label={label} error={num(v[k]) >= 0 ? undefined : "Enter a number"}>{(p) => <Input {...p} inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>;
  const written = BUDGET.writtenOn !== "";
  const changes = BUDGET.changes.filter((c) => all || c.touches.some((x) => mine.has(x)));
  const hidden = BUDGET.changes.length - BUDGET.changes.filter((c) => c.touches.some((x) => mine.has(x))).length;
  return (
    <div className="space-y-4">
      <Back />
      <Card>
        <h2 className="wide text-3xl sm:text-4xl">Budget Day</h2>
        {written ? (
          <>
            <p className="mt-2 max-w-prose text-muted-foreground">What the {BUDGET.year} Budget proposed for what you own. Written on {formatDate(BUDGET.writtenOn)}. Proposals can change until Parliament passes them.</p>
            {changes.length ? <ul className="mt-5 divide-y border-y">{changes.map((c) => <li key={c.title} className="grid gap-x-8 gap-y-2 py-4 md:grid-cols-[1fr_1fr_1fr]"><div><h3 className="font-semibold">{c.title}</h3><p className="text-sm text-muted-foreground">From {c.from}</p></div><p><span className="block text-sm text-muted-foreground">Before</span>{c.before}</p><p><span className="block text-sm text-muted-foreground">Proposed</span><span className="font-medium">{c.after}</span></p></li>)}</ul> : <p className="mt-5 text-lg font-semibold">Nothing in it changes what you own.</p>}
            {hidden > 0 && <Button variant="outline" size="sm" className="mt-4" onClick={() => setAll(!all)}>{all ? "Show only what touches me" : `Show ${hidden} more that ${hidden === 1 ? "does" : "do"} not touch you`}</Button>}
          </>
        ) : <p className="mt-2 max-w-prose text-lg">{today < BUDGET.expectedOn ? `The next Budget is expected on ${formatDate(BUDGET.expectedOn)}. Until then nobody knows what is in it, so this page guesses nothing. After it, the changes that touch your holdings appear here.` : "The Budget has been presented, and this page has not been updated for it yet. The rules below are the ones from before it."}</p>}
      </Card>
      <Card>
        <CardTitle>Test a change on your own figures</CardTitle>
        <CardDescription>Heard a rumour, or read a headline? Put the new numbers in. This is only a sum, not what will happen.</CardDescription>
        <div className="mt-4 grid gap-8 lg:grid-cols-2">
          <div className="grid content-start gap-4 sm:grid-cols-3">{box("shortPct", "Within a year (%)")}{box("longPct", "Held longer (%)")}{box("exempt", "Tax-free a year (₹)")}</div>
          <div aria-live="polite" className="num rounded-xl bg-muted p-5">
            {g.short + g.long < 1 ? <p>You have no gain on shares or equity funds to test this on.</p> : <>
              <p className="text-sm text-muted-foreground">If you sold all your shares and equity funds today</p>
              <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5"><dt>Gains within a year</dt><dd className="text-right">{formatInr(g.short)}</dd><dt>Gains held longer</dt><dd className="text-right">{formatInr(g.long)}</dd><dt>Tax under today&apos;s rules</dt><dd className="text-right font-semibold">{formatInr(a)}</dd><dt>Tax with your numbers</dt><dd className="text-right font-semibold">{formatInr(b)}</dd></dl>
              <p className="mt-3 text-lg font-semibold">{Math.abs(b - a) < 1 ? "No difference for you." : `${formatInr(Math.abs(b - a))} ${b > a ? "more" : "less"} tax.`}</p>
            </>}
          </div>
        </div>
      </Card>
      <Card>
        <CardTitle>The rules on what you own today</CardTitle><CardDescription>For tax year {TAX_RULES.taxYear}, checked on {formatDate(TAX_RULES.reviewedOn)}.</CardDescription>
        <dl className="mt-3 divide-y">{RULES.filter(([k]) => mine.has(k as never)).map(([k, name, text]) => <div key={k} className="grid gap-x-8 py-3 sm:grid-cols-[13rem_1fr]"><dt className="font-semibold">{name}</dt><dd>{text}</dd></div>)}</dl>
      </Card>
    </div>
  );
}

/** From April to July, the return for the year that just ended. After that, papers for the next one. */
export function ReturnHelper({ portfolio, today }: Props) {
  const year = today.slice(5) >= "04-01" && today.slice(5) <= "07-31" ? taxYearOf(today) - 1 : taxYearOf(today);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  // The Income-tax Act 2025, with its new form numbers, covers income from 1 April 2026.
  const fresh = year >= 2026;
  const f = (now: string, old: string) => (fresh ? `Form ${now} (once ${old})` : `Form ${old}`);
  const own = portfolio.holdings.filter((h) => ownerOf(h) === "Self");
  const has = (b: string) => own.some((h) => h.bucket === b);
  const banks = own.filter((h): h is BankHolding => h.bucket === "bank").map((h) => ({ label: `${h.bankName} ${h.schemeType}`, amount: interestInYear(h, year) })).filter((x) => x.amount > 0);
  const shares = own.some((h) => h.bucket === "other" && h.kind === "Shares and equity ETFs");
  const items: [string, string, string][] = [
    ["salary", f("130", "16"), "From your employer: salary and the tax cut on it."],
    ["168", f("168", "26AS"), "From the tax site: every TDS and payment reported in your name. The return should match it."],
    ["ais", "Annual Information Statement", "From the tax site: interest, dividends and sales reported by banks, brokers and funds."],
    ...(banks.length ? [["interest", `Interest certificates from ${new Set(banks.map((b) => b.label.split(" ").slice(0, -1).join(" "))).size} bank${banks.length === 1 ? "" : "s"} or issuers`, "Interest counts each year, even if it was not paid out."] as [string, string, string]] : []),
    ...(has("mutualFund") ? [["funds", "Capital gains statement from CAMS and KFintech", "Only if you sold or switched any units. A switch is a sale."] as [string, string, string]] : []),
    ...(shares ? [["shares", "Tax P&L report from your broker", "Shares sold, and dividends received."] as [string, string, string]] : []),
    ...(has("crypto") ? [["crypto", "Transaction report from each crypto exchange", "Every sale, including swaps of one token for another. Losses are reported but cannot be set off."] as [string, string, string]] : []),
    ...(has("insurance") ? [["policy", "Payout letter for any policy that ended", "Needed even when the payout is tax-free."] as [string, string, string]] : []),
    ...(portfolio.loans?.some((l) => l.kind === "Home loan") ? [["home", "Home loan interest certificate", "Useful only if you choose the old regime, or if the home is let out."] as [string, string, string]] : []),
    ["paid", "Receipts for advance tax you paid", "With the date and challan number."],
    ["bank", "A bank account checked on the tax site", "Refunds go only to an account that has been validated there."],
  ];
  const sold = reportFor(portfolio, year);
  const dividends = portfolio.advanceTax?.year === year ? (portfolio.advanceTax.dividends ?? 0) : 0;
  const total = banks.reduce((s, b) => s + b.amount, 0);
  return (
    <div className="space-y-4">
      <Back />
      <Card>
        <h2 className="wide text-3xl sm:text-4xl">Return Filing Helper</h2>
        <p className="mt-2 max-w-prose text-muted-foreground">For income from April {year} to March {year + 1}. Most people without a business file by 31 July {year + 1}. Check the date on the tax site, because it is sometimes moved.</p>
        <p className="num mt-4 font-semibold" aria-live="polite">{done.size} of {items.length} ready</p>
        <div className="mt-2 divide-y">{items.map(([id, name, why]) => <div key={id} className="py-3"><Checkbox label={name} checked={done.has(id)} onChange={(e) => { const n = new Set(done); if (e.target.checked) n.add(id); else n.delete(id); setDone(n); }} className="text-base font-semibold" /><p className="ml-6 text-sm text-muted-foreground">{why}</p></div>)}</div>
        <p className="mt-3 text-sm text-muted-foreground">Ticks here are not saved. File only at incometax.gov.in, and do not share your password with anyone who offers a bigger refund.</p>
      </Card>
      {banks.length > 0 && <Card><CardTitle>Interest from what you listed</CardTitle><CardDescription>Our own working for tax year {taxYearName(year)}. The bank&apos;s certificate is the one to use.</CardDescription><dl className="num mt-3 divide-y">{banks.map((b, i) => <div key={i} className="flex justify-between gap-4 py-2"><dt>{b.label}</dt><dd className="font-medium">{formatInr(b.amount)}</dd></div>)}<div className="flex justify-between gap-4 py-2.5 font-semibold"><dt>Total</dt><dd>{formatInr(total)}</dd></div></dl></Card>}
      <Card>
        <CardTitle>Sales and dividends you noted</CardTitle><CardDescription>Compare these with the broker&apos;s, fund and exchange reports. Those are the ones to use.</CardDescription>
        {sold.rows.length + dividends === 0 ? <p className="mt-3">None for this year.</p> : <dl className="num mt-3 divide-y">{sold.rows.length > 0 && <div className="flex justify-between gap-4 py-2"><dt>Sales</dt><dd className="text-right font-medium"><GainWords r={sold} /></dd></div>}{sold.crypto.tds > 0 && <div className="flex justify-between gap-4 py-2"><dt>TDS cut on crypto, to claim back</dt><dd className="font-medium">{formatInr(sold.crypto.tds)}</dd></div>}{dividends > 0 && <div className="flex justify-between gap-4 py-2"><dt>Dividends</dt><dd className="font-medium">{formatInr(dividends)}</dd></div>}</dl>}
        <p className="mt-3"><a href="#sold" className="font-semibold underline underline-offset-4">Open What I Sold and the CA Pack</a></p>
      </Card>
    </div>
  );
}
