"use client";
import { LoaderCircle, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { swapCautions } from "@/lib/cautions";
import { ASSET_TYPES, postTaxRate } from "@/lib/catalog";
import { compareSwitch, exitFacts, pastFromPrices, pastFromRate, type PastRow } from "@/lib/compare";
import { addMonths, monthsBetween } from "@/lib/dates";
import { formatDate, formatInr, formatPct } from "@/lib/format";
import { t } from "@/lib/i18n";
import { categoryOf, errorText, fundHistory, navOn, topCoins, type Coin, type FundHistory } from "@/lib/marketData";
import { effectiveTaxPct } from "@/lib/mathEngine";
import { RATES } from "@/lib/rates";
import type { Holding, HoldingValuation, PortfolioAnalysis, Settings } from "@/lib/types";
import { CautionList } from "./Cautions";
import { DataTable, type Column } from "./DataTable";
import { FundSearch } from "./FundSearch";
import { Rich } from "./Rich";
import { SwapRace } from "./SwapRace";
import { Return, RiskBadge } from "./shared";

interface Props { holdings: Holding[]; analysis: PortfolioAnalysis; settings: Settings; today: string }
const parse = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(/[₹,\s%]/g, "")));
const inRange = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi;

export function Compare(p: Props) {
  return (
    <div className="space-y-6">
      {p.holdings.length > 0 ? <SwapCheck {...p} /> : <Card><CardTitle>Swap check</CardTitle><CardDescription>Add a holding under My portfolio first. This tool compares what you own with something else.</CardDescription></Card>}
      <SameMoney {...p} />
    </div>
  );
}

function SwapCheck({ holdings, analysis, settings, today }: Props) {
  const [id, setId] = useState(holdings[0].id);
  const [altId, setAltId] = useState("nsc");
  // Typed figures belong to one pairing, so they reset when either side changes.
  const [typed, setTyped] = useState<{ key: string; cost?: string; stay?: string; move?: string }>({ key: "" });
  const [years, setYears] = useState("5");
  const h = holdings.find((x) => x.id === id) ?? holdings[0];
  const v = analysis.holdings.find((x) => x.id === h.id);
  const alt = ASSET_TYPES.find((t) => t.id === altId)!;
  if (!v) return null;
  const key = `${h.id}:${altId}`;
  const mine = typed.key === key ? typed : { key };
  const set = (k: "cost" | "stay" | "move") => (e: { target: { value: string } }) => setTyped({ ...mine, [k]: e.target.value });

  const n = parse(years);
  const facts = exitFacts(h, v, holdings, settings, today);
  const altRate = postTaxRate(alt, inRange(n, 0.5, 40) ? n : 5, settings);
  const stops = swapCautions(h, v, alt, inRange(n, 0.5, 40) ? n : 5, facts, today);
  const cost = mine.cost ?? String(facts.costPct);
  const stay = mine.stay ?? (facts.stayPct === null ? "" : facts.stayPct.toFixed(1));
  const move = mine.move ?? (altRate === null ? "" : altRate.toFixed(1));
  const ok = inRange(parse(cost), 0, 100) && inRange(parse(stay), -50, 50) && inRange(parse(move), -50, 50) && inRange(n, 0.5, 40);
  const r = ok && v.value > 0 ? compareSwitch({ value: v.value, tax: facts.tax, costPct: parse(cost), stayPct: parse(stay), movePct: parse(move), years: n }) : null;
  const row = (label: string, a: React.ReactNode, b: React.ReactNode) => <tr className="border-b align-top last:border-0"><th scope="row" className="py-2.5 pr-3 text-left font-normal text-muted-foreground">{label}</th><td className="px-3 py-2.5">{a}</td><td className="px-3 py-2.5">{b}</td></tr>;

  return (
    <Card>
      <CardTitle>{t("Swap check")}</CardTitle>
      <CardDescription>What leaving a holding would cost, and how long a different rate would take to earn that back.</CardDescription>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field id="w-own" label="What you own">{(a) => <Select {...a} value={h.id} onChange={(e) => setId(e.target.value)}>{holdings.map((x) => { const y = analysis.holdings.find((z) => z.id === x.id); return <option key={x.id} value={x.id}>{y ? `${y.label}, ${y.subType}` : x.id}</option>; })}</Select>}</Field>
        <Field id="w-alt" label="Compare it with">{(a) => <Select {...a} value={altId} onChange={(e) => setAltId(e.target.value)}>{ASSET_TYPES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>}</Field>
        <Field id="w-years" label="Years to look at">{(a) => <Input {...a} inputMode="decimal" value={years} onChange={(e) => setYears(e.target.value)} />}</Field>
        <Field id="w-stay" label="If you stay: after-tax % a year" hint={facts.stayPct === null ? "Not fixed. Type a rate to test" : "From this holding. You can change it"}>{(a) => <Input {...a} inputMode="decimal" value={stay} onChange={set("stay")} />}</Field>
        <Field id="w-move" label="If you move: after-tax % a year" hint={altRate === null ? "Not fixed. Type a rate to test" : "Rate now, after your tax slab. You can change it"}>{(a) => <Input {...a} inputMode="decimal" value={move} onChange={set("move")} />}</Field>
        <Field id="w-cost" label="Exit cost (% of value)" hint="Penalty, exit load or charges">{(a) => <Input {...a} inputMode="decimal" value={cost} onChange={set("cost")} />}</Field>
      </div>

      {stops.length > 0 && (
        <section aria-label="Stop and check" aria-live="polite" className="mt-5 rounded-xl border border-amber-500 bg-amber-100 p-4 text-amber-950">
          <h3 className="font-semibold">{facts.blocked ? "Stop: this cannot normally be done yet" : "Stop and check first"}</h3>
          <CautionList className="mt-2" items={stops} />
          {facts.blocked && <p className="mt-2 text-sm">The figures below only show the maths.</p>}
        </section>
      )}

      <div aria-live="polite" className="mt-4 rounded-lg bg-muted p-5">
        {v.value <= 0 ? <p>This holding has no value today, so there is nothing to compare.</p>
          : r === null ? <p>{stay === "" || move === "" ? "Type a yearly rate for each side to see the comparison. Neither this site nor anyone else knows future market returns, so none is filled in for you." : "Check the numbers above: one of them is missing or out of range."}</p> : (
            <>
              <p className="text-sm text-muted-foreground">Time to earn back the cost of leaving</p>
              <p className="num mt-1 text-3xl font-semibold leading-tight">{r.breakEvenYears === null ? "Never at these rates" : r.breakEvenYears === 0 ? "Straight away" : r.breakEvenYears < 1 ? `About ${Math.max(1, Math.round(r.breakEvenYears * 12))} months` : `${r.breakEvenYears.toFixed(1)} years`}</p>
              <dl className="num mt-4 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                {[["Value today", v.value], [`If you stay, after ${n} years`, r.stayValue], ["Tax and exit cost of leaving", r.taxInr + r.costInr], [`If you move, after ${n} years`, r.moveValue]].map(([l, x]) => <div key={l} className="flex justify-between gap-4 border-b border-slate-300 pb-1"><dt>{l}</dt><dd className="font-semibold">{formatInr(Number(x))}</dd></div>)}
              </dl>
              <SwapRace key={key} value={v.value} left={r.left} stayPct={parse(stay)} movePct={parse(move)} years={n} breakEven={r.breakEvenYears} />
              <p className="mt-3 max-w-prose text-sm">{facts.note} These amounts assume both rates hold for the whole time, which market-linked ones will not.</p>
            </>
          )}
      </div>

      <div className="mt-4 relative overflow-x-auto" tabIndex={0} role="region" aria-label="Side by side facts">
        <table className="w-full min-w-[26rem] text-sm">
          <thead><tr className="border-b text-left"><td /><th scope="col" className="px-3 py-2">{v.label}</th><th scope="col" className="px-3 py-2">{alt.name}</th></tr></thead>
          <tbody>
            {row("Risk", <RiskBadge risk={v.risk} />, <RiskBadge risk={alt.risk} />)}
            {row("Lock-in", v.liquidityLabel, alt.lockText)}
            {row("Protection", <Rich text={v.protection} />, <Rich text={alt.protection} />)}
            {row("Tax", <Rich text={v.notes[0]} />, <Rich text={alt.taxText} />)}
            {row("Watch for", v.notes.at(-1), `${alt.who ? `${alt.who.text}. ` : ""}${alt.watch}`)}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ---------- the same money elsewhere ---------- */

const FIXED = [
  { id: "ppf", name: "PPF", rate: RATES.smallSavings.rates.ppf, free: true },
  { id: "nsc", name: "National Savings Certificate", rate: RATES.smallSavings.rates.nsc, free: false },
  { id: "td", name: "Post office 5-year deposit", rate: RATES.smallSavings.rates.td5, free: false },
  { id: "sav", name: "Post office savings account", rate: RATES.smallSavings.rates.poSavings, free: false },
];

/** Only single purchases can be replayed; instalments and payouts would need every date. */
const isLump = (h: Holding, v: HoldingValuation | undefined) =>
  v !== undefined && v.invested > 0 && ((h.bucket === "mutualFund" && !h.sip && !((h.lots?.length ?? 0) > 1)) || h.bucket === "crypto" || (h.bucket === "other" && h.ratePct === null) || (h.bucket === "bank" && ["FD", "NSC", "KVP", "SGB"].includes(h.schemeType)));
const startOf = (h: Holding) => ("purchaseDate" in h ? h.purchaseDate : h.startDate);

interface Row extends PastRow { id: string; name: string; detail: string; mine?: boolean; remove?: () => void; missing?: string }

function SameMoney({ holdings, analysis, settings, today }: Props) {
  const [source, setSource] = useState("12");
  const [amount, setAmount] = useState("100000");
  const [funds, setFunds] = useState<FundHistory[]>([]);
  const [coins, setCoins] = useState<Coin[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const val = (id: string) => analysis.holdings.find((v) => v.id === id);
  const lumps = holdings.filter((h) => isLump(h, val(h.id)) && monthsBetween(startOf(h), today) >= 1);
  const held = lumps.find((h) => h.id === source);
  const from = held ? startOf(held) : addMonths(today, -(Number(source) || 12));
  const v = held ? val(held.id) : undefined;
  const sum = v ? v.invested : parse(amount);
  const ok = inRange(sum, 1, 1e12);
  const months = monthsBetween(from, today);

  async function guarded(job: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await job(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  const none: PastRow = { value: 0, afterTax: 0, realValue: 0, yearlyPct: 0 };
  const rows: Row[] = !ok ? [] : [
    ...(held && v ? [{ id: held.id, mine: true, name: v.label, detail: "What you own", ...pastFromPrices(sum, v.value / sum, "free", from, today, settings), ...afterTaxOf(v, from, today, settings) }] : []),
    ...FIXED.map((f) => ({ id: f.id, name: f.name, detail: `${f.rate}% a year, today's rate`, ...pastFromRate(sum, f.rate, f.free, from, today, settings) })),
    ...funds.map((f): Row => {
      const start = navOn(f, from);
      const remove = () => setFunds((x) => x.filter((y) => y !== f));
      const base = { id: f.code, name: f.name, detail: f.category, remove };
      return start === null ? { ...base, ...none, missing: "This fund has no price that far back" } : { ...base, ...pastFromPrices(sum, f.points[f.points.length - 1].nav / start, categoryOf(f.category, f.name).tax, from, today, settings) };
    }),
    ...chosen.flatMap((id): Row[] => {
      const c = coins?.find((x) => x.id === id);
      if (!c) return [];
      const base = { id, name: c.name, detail: "Crypto", remove: () => setChosen((x) => x.filter((y) => y !== id)) };
      return [source !== "12" || c.change1y === null ? { ...base, ...none, missing: "Free token history covers 1 year only" } : { ...base, ...pastFromPrices(sum, 1 + c.change1y / 100, "crypto", from, today, settings) }];
    }),
  ];
  const num = (label: string, get: (r: Row) => number, show: (r: Row) => React.ReactNode): Column<Row> => ({ label, right: true, sort: (r) => (r.missing ? null : get(r)), cell: (r) => (r.missing ? "" : show(r)) });
  const cols: Column<Row>[] = [
    { label: "Where", cell: (r) => <span className={r.mine ? "font-bold" : ""}>{r.name}<span className="block font-normal text-muted-foreground">{r.missing ?? r.detail}</span></span> },
    num("Grew to", (r) => r.value, (r) => formatInr(r.value)),
    num("After tax", (r) => r.afterTax, (r) => <span className="font-semibold">{formatInr(r.afterTax)}</span>),
    num("In money of that time", (r) => r.realValue, (r) => formatInr(r.realValue)),
    num(months >= 12 ? "After tax, a year" : "After tax, in total", (r) => r.yearlyPct, (r) => <Return pct={r.yearlyPct} />),
    { label: "Remove", cell: (r) => r.remove && <Button variant="ghost" size="icon" aria-label={`Remove ${r.name}`} onClick={r.remove}><X /></Button> },
  ];

  return (
    <Card>
      <CardTitle>{t("Same money, different places")}</CardTitle>
      <CardDescription>What one amount would have become elsewhere over the same time. This is history, not a forecast.</CardDescription>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field id="m-src" label="Start from">
          {(a) => (
            <Select {...a} value={held ? source : ["12", "36", "60"].includes(source) ? source : "12"} onChange={(e) => setSource(e.target.value)}>
              <optgroup label="Any amount"><option value="12">1 year ago</option><option value="36">3 years ago</option><option value="60">5 years ago</option></optgroup>
              {lumps.length > 0 && <optgroup label="When I bought">{lumps.map((h) => <option key={h.id} value={h.id}>{val(h.id)!.label}, {formatDate(startOf(h))}</option>)}</optgroup>}
            </Select>
          )}
        </Field>
        <Field id="m-amt" label="Amount (₹)" hint={held ? "The amount you invested in this holding" : undefined} error={!held && !ok ? "Enter an amount above 0" : undefined}>
          {(a) => <Input {...a} inputMode="decimal" value={held ? formatInr(sum) : amount} readOnly={Boolean(held)} onChange={(e) => setAmount(e.target.value)} />}
        </Field>
      </div>
      {ok && <div className="mt-5"><DataTable label="Same money compared" minWidth="48rem" rowKey={(r) => r.id} columns={cols} rows={rows} initial={{ col: 2, desc: true }} /></div>}
      <div className="mt-5 grid gap-6 border-t pt-5 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 font-semibold">Add a mutual fund</h3>
          <FundSearch action="Add" picked={funds.map((f) => f.code)} onPick={(h) => void guarded(async () => { const f = await fundHistory(String(h.schemeCode)); setFunds((x) => (x.some((y) => y.code === f.code) ? x : [...x, f])); })} />
        </div>
        <div>
          <h3 className="mb-2 font-semibold">Add a crypto token</h3>
          {coins ? (
            <Select aria-label="Crypto token" className="max-w-xs" value="" onChange={(e) => e.target.value && setChosen((x) => (x.includes(e.target.value) ? x : [...x, e.target.value]))}>
              <option value="">Choose a token</option>{coins.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.symbol})</option>)}
            </Select>
          ) : <Button variant="outline" disabled={busy} onClick={() => void guarded(async () => setCoins(await topCoins()))}>Load the token list</Button>}
        </div>
      </div>
      <div aria-live="polite" className="mt-2 text-sm">
        {busy && <p className="flex items-center gap-2"><LoaderCircle aria-hidden className="size-4 animate-spin" />Loading</p>}
        {error && <p className="text-rose-700">{error}</p>}
      </div>
      <p className="mt-4 max-w-prose text-sm text-muted-foreground">Since {formatDate(from)}. Schemes use today&apos;s rate for the whole period, with interest taxed each year. Lock-ins are ignored, so PPF is shown for its rate only. Funds and tokens use real past prices, taxed as if sold today{settings.includeCess ? `, with cess (${formatPct(effectiveTaxPct(30, true))} at the top rate)` : ""}. Inflation is your {formatPct(settings.inflationPct)} assumption.</p>
    </Card>
  );
}

/** The holding's own tax is already worked out in the portfolio, so it is reused here. */
function afterTaxOf(v: HoldingValuation, from: string, today: string, s: Settings) {
  const net = pastFromPrices(v.invested, (v.value - v.taxIfRealised) / v.invested, "free", from, today, s);
  return { afterTax: net.afterTax, realValue: net.realValue, yearlyPct: net.yearlyPct };
}
