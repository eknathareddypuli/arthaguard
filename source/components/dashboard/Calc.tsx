"use client";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardDescription } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { coinSale, costOfWaiting, deductionsLeft, goldTwoWays, HEALTH_LIMIT, idleMoney, ifItFalls, levers, monthlyFor, policyChoice, stepUp } from "@/lib/calc";
import { addMonths, daysBetween, monthsBetween } from "@/lib/dates";
import { formatDate, formatInr, formatPct } from "@/lib/format";
import { bankAccrual, premiumsPaid } from "@/lib/mathEngine";
import { EMERGENCY_MONTHS, goalFacts, linkedGoals } from "@/lib/money";
import { typicalFdRate } from "@/lib/rates";
import { isShare } from "@/lib/shares";
import { TAX_RULES } from "@/lib/taxRules";
import { TAX_SLABS, type InsuranceHolding, type Portfolio, type PortfolioAnalysis } from "@/lib/types";
import { Big, Row, Rows, span, Split, useBoxes } from "../pages/parts";

interface P { portfolio: Portfolio; analysis: PortfolioAnalysis; today: string }
const good = (...xs: number[]) => xs.every((x) => x >= 0 && x <= 1e11);
const str = (n: number) => (n ? String(Math.round(n * 100) / 100) : "");
const Hint = ({ children }: { children: ReactNode }) => <p className="mt-4 text-sm text-muted-foreground">{children}</p>;
const Ask = ({ children }: { children: ReactNode }) => <p>{children}</p>;
const pick = (id: string, label: string, value: string, set: (v: string) => void, options: readonly (readonly [string, string])[]) => <Field id={id} label={label}>{(a) => <Select {...a} value={value} onChange={(e) => set(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>}</Field>;
const readyOf = (a: PortfolioAnalysis) => (a.metrics.totalValueInr * a.metrics.liquidEmergencyPct) / 100;

function Gap({ portfolio, analysis, today }: P) {
  const f = useBoxes({ spend: str(portfolio.monthlyExpenses ?? 0), want: String(EMERGENCY_MONTHS.usual), have: String(Math.round(readyOf(analysis)) || ""), by: addMonths(today, 12) }, "cg");
  const [spend, want, have] = (["spend", "want", "have"] as const).map(f.n);
  const months = f.v.by ? monthsBetween(today, f.v.by) : 0;
  const short = spend * want - have;
  return <Split left={<>{f.box("spend", "Spending in a normal month (₹)")}{f.box("want", "Months you want covered", "Three to six is common. More if income is uneven")}{f.box("have", "Ready money now (₹)", "Savings and deposits you can reach in days")}<Field id="cg-by" label="Fill it by">{(a) => <Input {...a} type="date" min={today} value={f.v.by} onChange={(e) => f.set("by", e.target.value)} />}</Field></>}
    right={!good(spend, want, have) || spend <= 0 ? <Ask>Enter your monthly spending.</Ask> : short <= 0 ? <><Big label="Already covered">{(have / spend).toFixed(1)} months</Big><p className="mt-3">That is {formatInr(-short)} more than the {want} months you asked for.</p></> : months <= 0 ? <Ask>Choose a date at least a month from now.</Ask> : <><Big label={`Needed each month until ${formatDate(f.v.by)}`}>{formatInr(monthlyFor(spend * want, have, months, 0))}</Big><Rows><Row k={`${want} months of spending`} v={formatInr(spend * want)} /><Row k="Ready now" v={formatInr(have)} /><Row k="Still to fill" v={formatInr(short)} strong /></Rows><Hint>Interest is left out, so the last month may come a little early.</Hint></>} />;
}

function Idle({ portfolio, today }: P) {
  const savings = portfolio.holdings.flatMap((h) => (h.bucket === "bank" && h.schemeType === "Savings" ? [{ v: bankAccrual(h, today).value, r: h.ratePct }] : []));
  const total = savings.reduce((s, x) => s + x.v, 0);
  const rate = total > 0 ? savings.reduce((s, x) => s + x.v * x.r, 0) / total : 2.5;
  const f = useBoxes({ balance: String(Math.round(total) || 300000), keep: str((portfolio.monthlyExpenses ?? 0) * 2) || "100000", rate: str(rate), other: String(typicalFdRate(1)), slab: String(portfolio.settings.taxSlabPct) }, "ci");
  const [balance, keep, now, other] = (["balance", "keep", "rate", "other"] as const).map(f.n);
  const ok = good(balance, keep) && now >= 0 && now <= 20 && other >= 0 && other <= 20;
  const r = ok ? idleMoney({ balance, keep, ratePct: now, otherPct: other, slabPct: f.n("slab") }) : null;
  return <Split left={<>{f.box("balance", "Balance in savings (₹)")}{f.box("keep", "What you want kept there (₹)", "For bills and surprises")}{f.box("rate", "Interest it earns (%)")}{f.box("other", "Rate you could get elsewhere (%)", "Starts at a usual one-year deposit rate")}{pick("ci-slab", "Your tax slab", f.v.slab, (v) => f.set("slab", v), TAX_SLABS.map((s) => [String(s), `${s}%`]))}</>}
    right={!r ? <Ask>Check the figures. Rates can be up to 20%.</Ask> : r.idle <= 0 ? <Ask>Nothing is idle. All of it is money you want to keep there.</Ask> : r.lost <= 0 ? <Ask>The other rate is not higher, so nothing is lost by leaving it.</Ask> : <><Big label="Given up in a year, after tax">{formatInr(r.lost)}</Big><Rows><Row k="Idle money" v={formatInr(r.idle)} /><Row k="Earns now, after tax" v={formatInr(r.now)} /><Row k="Would earn, after tax" v={formatInr(r.other)} /><Row k="Over five years, at least" v={formatInr(r.lost * 5)} strong /></Rows><Hint>A deposit can be broken when needed, usually for a small penalty. The first ₹10,000 of savings interest can be tax-free in the old regime, which is not counted.</Hint></>} />;
}

function Sip({ portfolio }: P) {
  const sip = portfolio.holdings.reduce((s, h) => s + (h.bucket === "mutualFund" && h.sip ? h.sip.monthly : 0), 0);
  const f = useBoxes({ monthly: String(sip || 10000), step: "10", years: "15", growth: "" }, "cs");
  const [monthly, step, years, growth] = (["monthly", "step", "years", "growth"] as const).map(f.n);
  const typed = f.v.growth.trim() !== "";
  const r = good(monthly) && monthly > 0 && step >= 0 && step <= 50 && years >= 1 && years <= 50 && growth >= 0 && growth <= 30 ? stepUp({ monthly, stepPct: step, years: Math.round(years), growthPct: growth }) : null;
  return <Split left={<>{f.box("monthly", "Monthly amount now (₹)")}{f.box("step", "Raise it each year by (%)")}{f.box("years", "For how many years")}{f.box("growth", "Growth you want to assume (% a year)", "Yours to choose. Empty counts none")}</>}
    right={!r ? <Ask>Check the figures. The rise can be up to 50%, growth up to 30%, and years up to 50.</Ask> : <><Big label={typed ? `Extra after ${Math.round(years)} years, at your growth rate` : `Extra put in over ${Math.round(years)} years`}>{formatInr(r.up.value - r.flat.value)}</Big>
      <table className="mt-5 w-full"><thead><tr className="border-b text-sm text-muted-foreground"><th scope="col" className="py-1.5 text-left font-medium"><span className="sr-only">Line</span></th><th scope="col" className="py-1.5 text-right font-medium">Same amount</th><th scope="col" className="py-1.5 pl-3 text-right font-medium">Rising</th></tr></thead><tbody>{([["Last monthly amount", r.flat.last, r.up.last], ["Put in", r.flat.put, r.up.put], ...(typed ? [["Worth at your rate", r.flat.value, r.up.value] as const] : [])] as const).map(([k, a, b]) => <tr key={k} className="border-b last:border-0"><th scope="row" className="py-2 text-left font-normal">{k}</th><td className="py-2 text-right font-medium">{formatInr(a)}</td><td className="py-2 pl-3 text-right font-medium">{formatInr(b)}</td></tr>)}</tbody></table>
      <Hint>Funds do not grow evenly, and some years they fall. The growth rate is your guess, before tax.</Hint></>} />;
}

function Policy({ portfolio, today }: P) {
  const list = portfolio.holdings.filter((h): h is InsuranceHolding => h.bucket === "insurance" && h.maturityDate > today);
  const boxes = (h?: InsuranceHolding) => {
    if (!h) return { id: "typed", premium: "50000", left: "8", next: "6", years: "12", keep: "1000000", paidUp: "", surrender: "", growth: "", paid: "" };
    const paid = premiumsPaid(h, today);
    const left = Math.max(0, h.premiumYears - paid);
    return { id: h.id, premium: String(h.annualPremium), left: String(left), next: left ? String(Math.max(0, monthsBetween(today, addMonths(h.startDate, paid * 12)))) : "0", years: (daysBetween(today, h.maturityDate) / 365.25).toFixed(1), keep: String(h.maturityAmount), paidUp: "", surrender: str(h.surrenderValue ?? 0), growth: "", paid: h.sumAssured > 0 && h.premiumYears > 0 ? `By the usual formula, about ${formatInr((paid / h.premiumYears) * h.sumAssured)} before bonuses` : "" };
  };
  const f = useBoxes(boxes(list[0]), "cp");
  const [premium, left, next, years, keep, paidUp, surrender, growth] = (["premium", "left", "next", "years", "keep", "paidUp", "surrender", "growth"] as const).map(f.n);
  const ok = good(premium, left, next, keep, paidUp, surrender) && years > 0 && years <= 60 && left <= 60 && growth >= 0 && growth <= 20 && keep > 0;
  const quoted = f.v.surrender.trim() !== "";
  const typed = f.v.growth.trim() !== "";
  const r = ok ? policyChoice({ premium, left: Math.round(left), next: next / 12, years, keepGets: keep, paidUp, surrender, growthPct: growth }) : null;
  const rows = r ? ([["Keep paying", r.keep, true], ["Stop paying, stay in", typed ? r.stop : null, f.v.paidUp.trim() !== ""], ["Surrender", typed ? r.give : null, quoted]] as const) : [];
  return <><Split left={<>
    {list.length > 0 && <div className="sm:col-span-2">{pick("cp-id", "Policy", f.v.id, (v) => f.many(boxes(list.find((h) => h.id === v))), [...list.map((h) => [h.id, h.policyName] as const), ["typed", "Type in another"]])}</div>}
    {f.box("premium", "Yearly premium (₹)")}{f.box("left", "Premiums still to pay")}{f.box("next", "Months to the next premium")}{f.box("years", "Years to maturity")}
    {f.box("keep", "Paid at maturity if you keep it (₹)", "From the policy or the insurer's quote")}{f.box("surrender", "Surrender value today (₹)", "Ask the insurer for it in writing")}{f.box("paidUp", "Paid at maturity if you stop paying (₹)", f.v.paid || "Called the paid-up value")}{f.box("growth", "What the freed money would earn (%)", "After tax. Yours to choose")}
  </>} right={!r ? <Ask>Check the figures. The maturity amount and the years are needed.</Ask> : <>
    {quoted && r.earns !== null ? <Big label="Keeping it from today earns you">{formatPct(r.earns)} a year</Big> : <Big label="Still to pay if you keep it">{formatInr(r.toPay)}</Big>}
    {quoted && r.earns !== null && <p className="mt-2 text-sm text-muted-foreground">What you paid earlier is left out, since it is spent either way. If the freed money could earn more than this after tax, leaving comes out ahead. If less, keeping does.</p>}
    <h3 className="mt-5 font-semibold">In your hands on the maturity date</h3><Rows>{rows.map(([k, v, has]) => <Row key={k} k={k} v={!has ? "Needs the insurer's figure" : v === null ? "Needs your rate" : formatInr(v)} />)}</Rows>
    <Hint>For the last two, the unpaid premiums and any surrender value are put aside at a rate you type.</Hint>
  </>} />
    <h3 className="mt-8 text-lg font-semibold">Before any of the three</h3>
    <ul className="mt-2 list-disc space-y-1.5 pl-5"><li>Life cover ends with a surrender and shrinks when premiums stop. New cover costs more with age, and health can rule it out.</li><li>Surrender value depends on when the policy was issued. The rules were eased for policies issued from 1 October 2024.</li><li>Leaving within two years, or five for a ULIP, can bring back tax you saved earlier. The money received can also be taxable.</li><li>A loan against the policy may cover a short need and keep the cover.</li></ul></>;
}

function Halves({ portfolio, analysis }: P) {
  const list = portfolio.holdings.filter((h) => isShare(h)).map((h) => analysis.holdings.find((v) => v.id === h.id)!).filter((v) => v && v.value > 0).sort((a, b) => b.value - a.value);
  const f = useBoxes({ id: list[0]?.id ?? "typed", value: String(Math.round(list[0]?.value ?? 200000)), total: String(Math.round(analysis.metrics.totalValueInr) || ""), fall: "50", spend: str(portfolio.monthlyExpenses ?? 0) }, "ch");
  const [value, total, fall, spend] = (["value", "total", "fall", "spend"] as const).map(f.n);
  const r = good(value, total, spend) && value > 0 && fall > 0 && fall <= 100 ? ifItFalls({ value, total: Math.max(total, value), fallPct: fall, spend }) : null;
  return <Split left={<>{list.length > 0 && <div className="sm:col-span-2">{pick("ch-id", "Share", f.v.id, (v) => f.many({ id: v, value: String(Math.round(list.find((x) => x.id === v)?.value ?? 200000)) }), [...list.map((x) => [x.id, x.label] as const), ["typed", "Type in another"]])}</div>}{f.box("value", "Its value today (₹)")}{f.box("fall", "It falls by (%)")}{f.box("total", "Everything you own (₹)")}{f.box("spend", "Spending in a normal month (₹)", "Can stay empty")}</>}
    right={!r ? <Ask>Enter the value, and a fall from 1% to 100%.</Ask> : <><Big label={`Gone after a ${formatPct(fall, 0)} fall`}>{formatInr(r.lost)}</Big><Rows><Row k="Share of everything you own" v={formatPct(r.before)} /><Row k="All your money falls by" v={formatPct(r.ofAll)} strong />{r.months !== null && <Row k="That is spending for" v={`${r.months.toFixed(1)} months`} />}<Row k="Climb needed to get back" v={r.climb === null ? "Nothing is left to climb" : formatPct(r.climb, 0)} /></Rows><Hint>This is not a forecast. Single companies do fall this far, and some never come back. A whole market has usually recovered in time.</Hint></>} />;
}

function Gold() {
  const f = useBoxes({ amount: "200000", making: "12", cut: "3", storage: "", fund: "0.8", years: "5", rise: "" }, "cj");
  const [amount, making, cut, storage, fund, years, rise] = (["amount", "making", "cut", "storage", "fund", "years", "rise"] as const).map(f.n);
  const r = good(amount, storage) && amount > 0 && making >= 0 && making <= 60 && cut >= 0 && cut <= 50 && fund >= 0 && fund <= 5 && years >= 0 && years <= 50 && rise >= -90 && rise <= 1000 ? goldTwoWays({ amount, makingPct: making, cutPct: cut, storage, fundPct: fund, years, risePct: rise }) : null;
  return <Split left={<>{f.box("amount", "Amount to spend (₹)")}{f.box("years", "Years you would hold it")}{f.box("making", "Making charge (% of the gold)", "It differs a lot by design")}{f.box("cut", "Taken off when you sell it (%)", "For melting and wear")}{f.box("storage", "Locker rent a year (₹)", "Only what is for this")}{f.box("fund", "Gold fund cost (% a year)", "The total expense ratio")}{f.box("rise", "If the gold price changes by (%)", "Yours to choose. Empty means no change")}</>}
    right={!r ? <Ask>Check the figures.</Ask> : <><Big label="Of the jewellery bill, this is not gold">{formatInr(r.gone)}</Big>
      <table className="mt-5 w-full"><thead><tr className="border-b text-sm text-muted-foreground"><th scope="col" className="py-1.5 text-left font-medium"><span className="sr-only">Line</span></th><th scope="col" className="py-1.5 text-right font-medium">Jewellery</th><th scope="col" className="py-1.5 pl-3 text-right font-medium">Gold fund</th></tr></thead><tbody>{([["Gold you get on day one", formatInr(r.gold), formatInr(amount)], [`If sold after ${years} years`, formatInr(r.jewel.value), formatInr(r.fund.value)], ["Gold must rise this much to get your money back", r.jewel.level === null ? "Not possible" : formatPct(r.jewel.level), formatPct(r.fund.level)]] as const).map(([k, a, b]) => <tr key={k} className="border-b last:border-0"><th scope="row" className="py-2 pr-2 text-left font-normal">{k}</th><td className="py-2 text-right font-medium">{a}</td><td className="py-2 pl-3 text-right font-medium">{b}</td></tr>)}</tbody></table>
      <Hint>Jewellery is also worn and passed on, which has no rupee figure here. Tax on a gain is left out of both. GST of 3% on the bill is counted.</Hint></>} />;
}

function Coin({ portfolio, analysis }: P) {
  const list = portfolio.holdings.flatMap((h) => (h.bucket === "crypto" ? [{ h, v: analysis.holdings.find((x) => x.id === h.id)! }] : [])).filter((x) => x.v && x.h.quantity > 0);
  const fill = (id: string) => { const x = list.find((y) => y.h.id === id); return x ? { id, quantity: String(x.h.quantity), price: String(Number((x.v.value / x.h.quantity).toPrecision(7))), cost: String(Math.round(x.v.invested)) } : { id: "typed", quantity: "1", price: "100000", cost: "60000" }; };
  const f = useBoxes(fill(list[0]?.h.id ?? ""), "cc");
  const [quantity, price, cost] = (["quantity", "price", "cost"] as const).map(f.n);
  const r = quantity > 0 && price > 0 && cost >= 0 && good(quantity * price, cost) ? coinSale({ quantity, price, cost }) : null;
  return <Split left={<>{list.length > 0 && <div className="sm:col-span-2">{pick("cc-id", "Coin", f.v.id, (v) => f.many(fill(v)), [...list.map((x) => [x.h.id, x.v.label] as const), ["typed", "Type in another"]])}</div>}{f.box("quantity", "Quantity to sell")}{f.box("price", "Price of one (₹)")}{f.box("cost", "What this quantity cost you (₹)", "The buying price alone. Fees cannot be taken off")}</>}
    right={!r ? <Ask>Enter the quantity and the price.</Ask> : <><Big label="Yours after tax">{formatInr(r.keep)}</Big><Rows><Row k="Sale value" v={formatInr(r.sale)} /><Row k={r.gain < 0 ? "Loss" : "Gain"} v={formatInr(Math.abs(r.gain))} /><Row k="Tax at 30%, with 4% cess" v={formatInr(r.tax)} /><Row k="TDS held back at the sale, 1%" v={formatInr(r.tds)} /><Row k="Reaches you on the day" v={formatInr(r.onDay)} /><Row k={r.later < 0 ? "Comes back with your tax return" : "Still to pay as tax later"} v={formatInr(Math.abs(r.later))} strong /></Rows><Hint>{r.gain < 0 ? "This loss cannot lower tax on another coin, or on anything else. " : ""}Surcharge on very high incomes and exchange fees are left out. Small sales in a year can escape TDS, but not the tax.</Hint></>} />;
}

function Deductions({ portfolio, today }: P) {
  const f = useBoxes({ c80: "", nps: "", own: "", parents: "", a: "n", b: "y", slab: String(portfolio.settings.taxSlabPct) }, "cd");
  const [c80, nps, own, parents] = (["c80", "nps", "own", "parents"] as const).map(f.n);
  const r = good(c80, nps, own, parents) ? deductionsLeft({ c80, nps, own, parents, ownOver60: f.v.a === "y", parentsOver60: f.v.b === "y", slabPct: f.n("slab") }) : null;
  const y = Number(today.slice(0, 4)) + (today.slice(5) > "03-31" ? 1 : 0);
  const end = `${y}-03-31`;
  return <><p className="mb-5 rounded-xl bg-muted px-4 py-3">These count only in the old regime. <a href="old-or-new-regime/" className="font-semibold underline underline-offset-4">Old or New Regime</a> shows which one costs you less.</p><Split left={<>
    {f.box("c80", "PF, PPF, ELSS, life premiums, fees (₹)", "Include PF taken from your salary")}{f.box("nps", "Your own extra NPS (₹)")}{f.box("own", "Health premium, you and family (₹)")}{f.box("parents", "Health premium, your parents (₹)")}
    <div className="space-y-2 sm:col-span-2"><Checkbox id="cd-a" label="I or my spouse is 60 or older" checked={f.v.a === "y"} onChange={(e) => f.set("a", e.target.checked ? "y" : "n")} /><Checkbox id="cd-b" label="A parent is 60 or older" checked={f.v.b === "y"} onChange={(e) => f.set("b", e.target.checked ? "y" : "n")} /></div>
    {pick("cd-slab", "Your old-regime tax slab", f.v.slab, (v) => f.set("slab", v), TAX_SLABS.filter((s) => [0, 5, 20, 30].includes(s) || String(s) === f.v.slab).map((s) => [String(s), `${s}%`]))}
  </>} right={!r ? <Ask>Check the figures.</Ask> : <><Big label={`Room left until ${formatDate(end)}`}>{formatInr(r.left)}</Big><p className="mt-2">Filled completely, it would lower tax by up to {formatInr(r.tax)} at your slab.</p><Rows>{r.rows.map((x) => <Row key={x.name} k={<>{x.name}<span className="block text-sm text-muted-foreground">{formatInr(x.used)} of {formatInr(x.limit)}</span></>} v={x.left === 0 ? "Full" : `${formatInr(x.left)} left`} />)}</Rows><Hint>In the 30% slab, a rupee spent saves about 31 paise of tax, so spending only for the deduction still costs the rest. Most of these lock the money for years. Health limits are {formatInr(HEALTH_LIMIT.under60)}, or {formatInr(HEALTH_LIMIT.over60)} from age 60.</Hint></>} /></>;
}

function Waiting({ portfolio, analysis, today }: P) {
  const goals = linkedGoals(portfolio.goals, analysis).filter((g) => monthsBetween(today, g.date) > 0);
  const fill = (id: string) => { const g = goals.find((x) => x.id === id); return g ? { id, target: String(Math.round(goalFacts(g, portfolio.settings.inflationPct, today).futureCost)), have: String(Math.round(g.saved)), years: (monthsBetween(today, g.date) / 12).toFixed(1) } : { id: "typed", target: "2000000", have: "0", years: "10" }; };
  const f = useBoxes({ ...fill(goals[0]?.id ?? ""), wait: "12", growth: "" }, "cw");
  const [target, have, years, wait, growth] = (["target", "have", "years", "wait", "growth"] as const).map(f.n);
  const months = Math.round(years * 12);
  const r = good(target, have) && target > 0 && months >= 1 && months <= 600 && growth >= 0 && growth <= 30 ? costOfWaiting({ target, have, months, wait, growthPct: growth }) : null;
  return <Split left={<>{goals.length > 0 && <div className="sm:col-span-2">{pick("cw-id", "Goal", f.v.id, (v) => f.many(fill(v)), [...goals.map((g) => [g.id, g.name] as const), ["typed", "Type in another"]])}</div>}{f.box("target", "Needed on that day (₹)", "With price rises counted")}{f.box("have", "Set aside already (₹)")}{f.box("years", "Years left")}{pick("cw-wait", "If you start later by", f.v.wait, (v) => f.set("wait", v), [["6", "6 months"], ["12", "1 year"], ["24", "2 years"], ["36", "3 years"], ["60", "5 years"]])}{f.box("growth", "Growth you want to assume (% a year)", "Yours to choose. Empty counts none")}</>}
    right={!r ? <Ask>Check the figures. Years can be up to 50.</Ask> : r.now <= 0 ? <Ask>What you have already reaches it, at the growth you typed.</Ask> : r.later === null ? <><Big label="Starting now, each month">{formatInr(r.now)}</Big><p className="mt-3">A wait of {span(wait)} leaves no time at all.</p></> : <><Big label={`Waiting ${span(wait)} adds, each month`}>{formatInr(r.later - r.now)}</Big><Rows><Row k="Starting now, each month" v={formatInr(r.now)} /><Row k="Starting later, each month" v={formatInr(r.later)} /><Row k="Put in, starting now" v={formatInr(r.putNow)} /><Row k="Put in, starting later" v={formatInr(r.putLater!)} /></Rows><Hint>{growth > 0 ? "The growth rate is your guess. Growth is uneven, and can be negative." : "With no growth counted, the total is the same and only the monthly amount changes."}</Hint></>} />;
}

function Levers({ portfolio }: P) {
  const r0 = portfolio.retirement;
  const f = useBoxes({ have: str(r0?.have ?? 0), save: str(r0?.save ?? 0), years: str(r0?.years ?? 0), spend: str(r0?.spend ?? 0), before: r0 ? String(r0.before) : "", after: r0 ? String(r0.after) : "", y: "2", m: "10", l: "10" }, "cr");
  const [have, save, years, spend, before, after, y, m, l] = (["have", "save", "years", "spend", "before", "after", "y", "m", "l"] as const).map(f.n);
  const ok = good(have, save) && spend > 0 && years > 0 && years <= 50 && before >= 0 && before <= 20 && after >= 0 && after <= 20 && y > 0 && y <= 20 && m > 0 && m <= 500 && l > 0 && l < 100;
  const r = ok ? levers({ have, save, years, spend, before, after }, portfolio.settings.inflationPct, { years: y, morePct: m, lessPct: l }) : null;
  const max = r ? Math.max(1, ...r.ways.map((w) => w.years)) : 1;
  const text = (w: { years: number; capped: boolean }) => (w.capped ? "Over 70 years" : `${w.years.toFixed(1)} years`);
  return <Split left={<>{f.box("have", "Saved for retirement so far (₹)")}{f.box("save", "Saved each month (₹)")}{f.box("years", "Years until you stop working")}{f.box("spend", "Spending then, in today's money (₹ a month)")}{f.box("before", "Growth before (% a year)", "Yours to choose")}{f.box("after", "Growth after (% a year)", "Yours to choose")}<p className="border-t pt-4 font-semibold sm:col-span-2">Size of each change</p>{f.box("y", "Work longer by (years)")}{f.box("m", "Save more by (%)")}{f.box("l", "Spend less by (%)")}</>}
    right={!r ? <Ask>Enter your savings, spending and years. They are filled in for you if you have used the Retirement tab.</Ask> : <><Big label="As it is, the money lasts">{text(r.now)}</Big><ol className="mt-5 space-y-4">{r.ways.map((w) => <li key={w.id}><p className="flex flex-wrap justify-between gap-x-3"><span>{w.name}</span><span className="font-semibold">{text(w)}</span></p><div aria-hidden className="mt-1.5 h-2.5 rounded-full bg-ring" style={{ width: `${Math.max(1, (w.years / max) * 100)}%` }} /></li>)}</ol><Hint>One change at a time, longest first. Inflation is {formatPct(portfolio.settings.inflationPct)}, from Settings. Growth is your guess, and an even one.</Hint></>} />;
}

export const CALCS = {
  gap: ["Fill the Gap", "The monthly saving that completes your emergency money by a date.", Gap],
  idle: ["Idle Money", "What a low-interest balance costs you in a year.", Idle],
  sip: ["SIP Step-Up", "A monthly amount that rises each year, against one that stays the same.", Sip],
  policy: ["Keep, Stop or Surrender?", "Three ways to go on with a savings policy, measured on the same day.", Policy],
  halves: ["What If It Halves?", "One share falls. See what it does to everything you own.", Halves],
  gold: ["Jewellery or Gold Fund?", "What each one costs, and the gold price each needs to break even.", Gold],
  coin: ["After-Tax Sale", "What one crypto sale leaves you, and when the tax is due.", Coin],
  deductions: ["Deductions Left This Year", "The old-regime limits you have not used yet.", Deductions],
  waiting: ["Cost of Waiting", "What a later start adds to the monthly amount.", Waiting],
  levers: ["Which Change Helps Most?", "Work longer, save more or spend less, side by side.", Levers],
} as const;
export function Calc({ id, ...p }: P & { id?: string }) {
  const [name, what, Body] = CALCS[(id && id in CALCS ? id : "gap") as keyof typeof CALCS];
  return (
    <div className="space-y-4">
      <a href="#tools" className="inline-flex items-center gap-1.5 font-medium underline decoration-slate-400 underline-offset-4"><ArrowLeft aria-hidden className="size-4" />Tools</a>
      <Card><h2 className="wide text-3xl">{name}</h2><CardDescription className="text-base">{what}</CardDescription><div className="mt-6"><Body {...p} /></div></Card>
      <p className="text-sm text-muted-foreground">Nothing typed here is saved. Tax rules are for {TAX_RULES.taxYear}.</p>
    </div>
  );
}
