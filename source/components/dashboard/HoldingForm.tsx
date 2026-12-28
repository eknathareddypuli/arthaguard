"use client";
import { LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { draftCautions } from "@/lib/cautions";
import { addMonths, monthsBetween } from "@/lib/dates";
import { formatDate, formatInr } from "@/lib/format";
import { categoryOf, errorText, fundHistory, type FundHit } from "@/lib/marketData";
import { goldValue, instalments, instalmentsSince } from "@/lib/mathEngine";
import { RATES } from "@/lib/rates";
import { sipUnits } from "@/lib/sip";
import { TOKEN_SYMBOLS } from "@/lib/tokens";
import { BANK_SCHEME_TYPES, CRYPTO_VENUES, GOLD_PURITIES, MF_CATEGORIES, OTHER_KINDS, OWNERS, POLICY_TYPES, SECTORS, TAX_SLABS, type BucketId, type GoldPurity, type Holding, type PriceBook, type Settings } from "@/lib/types";
import { holdingSchema } from "@/lib/validation";
import { CautionList } from "./Cautions";
import { FundSearch } from "./FundSearch";

type Values = Record<string, string>;
export type Prefill = Values;
const str = (n: number | null) => (n === null ? "" : String(n));
const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(/[₹,\s%]/g, "")));

const EMPTY: Values = {
  bankName: "", schemeType: "FD", principal: "", ratePct: "", startDate: "", maturityDate: "", taxSlabPct: "", bondValue: "", originalSubscriber: "yes",
  schemeName: "", amfiCode: "", category: "Large Cap", invested: "", currentValue: "", units: "", months: "",
  policyName: "", policyType: "Traditional", annualPremium: "", premiumYears: "", maturityAmount: "", sumAssured: "", surrenderValue: "",
  kind: "EPF", name: "", grams: "", purity: "24",
  coinId: "", symbol: "BTC", quantity: "", buyPrice: "", buyCurrency: "INR", venue: "Indian exchange",
  owner: "Self", shareMode: "each", buyDate: "", lastPrice: "", priceOn: "", sector: "Not set", employer: "",
  plan: "once", sipMonthly: "", sipStart: "", sipEnd: "",
};
const round = (n: number, d: number) => Number(n.toFixed(d));

const toValues = (h: Holding, today: string): Values => ({ ...fields(h, today), owner: h.owner ?? "Self" });
function fields(h: Holding, today: string): Values {
  if (h.bucket === "bank") return { ...EMPTY, bankName: h.bankName, schemeType: h.schemeType, principal: str(h.principal), ratePct: str(h.ratePct), startDate: h.startDate, maturityDate: h.maturityDate ?? "", taxSlabPct: str(h.taxSlabPct), bondValue: str(h.currentValue), originalSubscriber: h.originalSubscriber ? "yes" : "" };
  if (h.bucket === "insurance") return { ...EMPTY, policyName: h.policyName, policyType: h.policyType, annualPremium: str(h.annualPremium), premiumYears: str(h.premiumYears), startDate: h.startDate, maturityDate: h.maturityDate, maturityAmount: str(h.maturityAmount), sumAssured: str(h.sumAssured), surrenderValue: str(h.surrenderValue) };
  const months = String(monthsBetween(h.purchaseDate, today));
  if (h.bucket === "other") return { ...EMPTY, kind: h.kind, name: h.name, invested: str(h.invested), currentValue: str(h.currentValue), ratePct: str(h.ratePct), grams: str(h.grams ?? null), purity: String(h.purity ?? 24), months,
    shareMode: h.quantity ? "each" : "total", quantity: str(h.quantity ?? null), buyPrice: str(h.buyPrice ?? null), lastPrice: str(h.lastPrice ?? null), buyDate: h.purchaseDate, priceOn: h.priceOn ?? today, sector: h.sector ?? "Not set", employer: h.employer ? "yes" : "" };
  if (h.bucket === "mutualFund") return { ...EMPTY, schemeName: h.schemeName, amfiCode: h.amfiCode ?? "", category: h.category, invested: str(h.invested), currentValue: str(h.currentValue), units: str(h.units), months, ...(h.lots ? { plan: "statement" } : h.sip ? { plan: "sip", sipMonthly: str(h.sip.monthly), sipStart: h.purchaseDate, sipEnd: h.sip.endDate ?? "" } : {}) };
  return { ...EMPTY, coinId: h.coinId ?? "", symbol: h.symbol, quantity: str(h.quantity), buyPrice: str(h.buyPrice), buyCurrency: h.buyCurrency, venue: h.venue, months };
}

/** The current official rate as a hint; the visitor's own rate may differ by opening date. */
function schemeRate(type: string): string | undefined {
  const r = RATES.smallSavings.rates;
  const rate = ({ PPF: r.ppf, SCSS: r.scss, SSY: r.ssy, NSC: r.nsc, KVP: r.kvp, MIS: r.mis, "RBI Bond": RATES.rbiBond.rate, SGB: 2.5 } as Record<string, number>)[type];
  if (type === "Post Office TD") return `Now ${r.td1}% to ${r.td5}%, by term`;
  return rate === undefined ? undefined : type === "SGB" ? "2.5% on most issues" : `Now ${rate}%. Yours is set by when you opened it`;
}

interface Props { bucket: BucketId; holding: Holding | null; prefill?: Prefill; today: string; holdings: readonly Holding[]; settings: Settings; prices: PriceBook; onSave(h: Holding): void; onClose(): void }

export function HoldingForm({ bucket, holding, prefill, today, holdings, settings, prices, onSave, onClose }: Props) {
  const [initial] = useState<Values>(() => (holding ? toValues(holding, today) : { ...EMPTY, startDate: today, priceOn: today, ...prefill }));
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: string) => (e: { target: { value: string } }) => { setErrors(({ [key]: _, ...rest }) => rest); setV((x) => ({ ...x, [key]: e.target.value, ...(key === "lastPrice" ? { priceOn: today } : {}) })); };
  const is = (...types: string[]) => types.includes(v.schemeType);
  const gold = bucket === "other" && v.kind === "Gold";
  const weight = gold ? num(v.grams) : null;
  const goldNow = weight && weight > 0 ? goldValue({ kind: "Gold", grams: weight, purity: Number(v.purity) as GoldPurity }, prices) : null;
  const each = bucket === "other" && v.kind === "Shares and equity ETFs" && v.shareMode === "each";
  const sip = bucket === "mutualFund" && v.plan === "sip";
  const old = holding?.bucket === "mutualFund" ? holding : null;
  // Purchases read from a statement stay while the figures they add up to are untouched.
  const statement = v.plan === "statement" && old?.lots ? old.lots : null;
  // The past-NAV units stay valid only while nothing they were worked out from has changed.
  const [found, setFound] = useState<{ key: string; lots: number[] } | null>(null);
  const [fund, setFund] = useState<{ busy: boolean; error?: string; nav?: { code: string; price: number; date: string } }>({ busy: false });
  const sipKey = [v.amfiCode, v.sipMonthly, v.sipStart, v.sipEnd, v.units].join("|");
  const sipDates = sip && v.sipStart ? instalments({ purchaseDate: v.sipStart, sip: { monthly: 1, endDate: v.sipEnd || null, countedTo: today } }, today) : [];
  const sipInvested = sip && num(v.sipMonthly) ? sipDates.length * num(v.sipMonthly)! : null;
  const units = num(v.units);
  const code = v.amfiCode.trim();
  const navNow = fund.nav?.code === code ? fund.nav : prices.nav[code]?.price ? { price: prices.nav[code].price!, date: prices.nav[code].asOf ?? today } : null;
  const fundNow = bucket === "mutualFund" && units && units > 0 && navNow ? { value: units * navNow.price, date: navNow.date } : null;
  const contributes = v.kind === "EPF" || v.kind === "NPS";

  const [newId] = useState(() => crypto.randomUUID() as string);
  function build(): { value: unknown; monthsError?: string } {
    const id = holding?.id ?? newId;
    if (bucket === "bank") {
      return { value: {
        id, bucket, bankName: v.bankName, schemeType: v.schemeType, principal: num(v.principal), ratePct: num(v.ratePct), startDate: v.startDate,
        maturityDate: is("Savings") ? null : v.maturityDate || null, taxSlabPct: num(v.taxSlabPct),
        currentValue: is("SGB") ? num(v.bondValue) : null, originalSubscriber: is("SGB") && v.originalSubscriber === "yes", ...(v.owner === "Self" ? {} : { owner: v.owner }),
      } };
    }
    if (bucket === "insurance") {
      return { value: { id, bucket, policyName: v.policyName, policyType: v.policyType, annualPremium: num(v.annualPremium), premiumYears: num(v.premiumYears), startDate: v.startDate, maturityDate: v.maturityDate, maturityAmount: num(v.maturityAmount), sumAssured: num(v.sumAssured), surrenderValue: num(v.surrenderValue), ...(v.owner === "Self" ? {} : { owner: v.owner }) } };
    }
    const owner = v.owner === "Self" ? {} : { owner: v.owner };
    if (each) {
      const [q, buy, last] = [num(v.quantity), num(v.buyPrice), num(v.lastPrice)];
      const guessed = holding?.bucket === "other" && holding.dateGuessed && v.buyDate === initial.buyDate;
      return { value: {
        id, bucket, kind: v.kind, name: v.name, quantity: q ?? NaN, buyPrice: buy ?? NaN, lastPrice: last ?? NaN, priceOn: v.priceOn, purchaseDate: v.buyDate, sector: v.sector,
        invested: (q ?? 0) * (buy ?? 0), currentValue: (q ?? 0) * (last ?? 0), ratePct: null, ...(v.employer ? { employer: true } : {}), ...(guessed ? { dateGuessed: true } : {}), ...owner,
      } };
    }
    if (sip) {
      // Editing only the name must not mark later instalments as counted.
      const same = old?.sip && ["units", "currentValue", "sipMonthly", "sipStart"].every((k) => v[k] === initial[k]);
      const countedTo = same ? old.sip!.countedTo : today;
      const n = same ? instalments({ purchaseDate: v.sipStart, sip: { monthly: 1, endDate: v.sipEnd || null, countedTo } }, today).length : sipDates.length;
      const lots = found?.key === sipKey ? found.lots : same ? old.sip!.lots : undefined;
      return { value: {
        id, bucket, schemeName: v.schemeName, amfiCode: code || null, category: v.category, invested: n * (num(v.sipMonthly) ?? 0), currentValue: fundNow ? round(fundNow.value, 2) : num(v.currentValue), units,
        purchaseDate: v.sipStart, sip: { monthly: num(v.sipMonthly), endDate: v.sipEnd || null, countedTo, ...(lots ? { lots } : {}) }, ...owner,
      } };
    }
    if (statement && old) {
      return { value: {
        id, bucket, schemeName: v.schemeName, amfiCode: code || null, category: v.category, invested: old.invested, currentValue: fundNow ? round(fundNow.value, 2) : num(v.currentValue), units: old.units,
        purchaseDate: old.purchaseDate, lots: statement, ...owner,
      } };
    }
    const months = num(v.months);
    const ok = months !== null && Number.isInteger(months) && months >= 0 && months <= 600;
    // Keep the exact stored date unless the months were actually changed.
    const purchaseDate = holding && "purchaseDate" in holding && v.months === initial.months ? holding.purchaseDate : ok ? addMonths(today, -months) : today;
    const monthsError = ok ? undefined : "Enter whole months, such as 18";
    if (bucket === "other") return { monthsError, value: { id, bucket, kind: v.kind, name: v.name, invested: num(v.invested), currentValue: goldNow ?? num(v.currentValue), ratePct: contributes ? num(v.ratePct) : null, purchaseDate, ...(gold && v.grams.trim() ? { grams: weight, purity: Number(v.purity) } : {}), ...owner } };
    return bucket === "mutualFund"
      ? { monthsError, value: { id, bucket, schemeName: v.schemeName, amfiCode: code || null, category: v.category, invested: num(v.invested), currentValue: fundNow ? round(fundNow.value, 2) : num(v.currentValue), units, purchaseDate, ...owner } }
      : { monthsError, value: { id, bucket, symbol: v.symbol, coinId: v.coinId || null, quantity: num(v.quantity), buyPrice: num(v.buyPrice), buyCurrency: v.buyCurrency, venue: v.venue, purchaseDate, ...owner } };
  }

  const draft = build();
  const checked = draft.monthsError ? null : holdingSchema.safeParse(draft.value);
  const warnings = checked?.success ? draftCautions(checked.data, { holdings, settings, prices, today }) : [];

  function submit(e: FormEvent) {
    e.preventDefault();
    const { value, monthsError } = build();
    const parsed = holdingSchema.safeParse(value);
    const early = (each && (v.buyDate > today || v.priceOn > today)) || (sip && !sipDates.length);
    if (parsed.success && !monthsError && !early) return onSave(parsed.data);
    const next: Record<string, string> = {};
    const rename: Record<string, string> = each ? { purchaseDate: "buyDate", invested: "", currentValue: "" } : sip ? { purchaseDate: "sipStart", sip: "sipMonthly", invested: "" } : {};
    for (const i of parsed.error?.issues ?? []) {
      const mapped = rename[String(i.path[0])];
      if (mapped === "") continue;
      const key = mapped ?? (bucket === "bank" && i.path[0] === "currentValue" ? "bondValue" : String(i.path[0]));
      next[key] ??= i.message;
    }
    // Zod skips cross-field rules while a basic field is invalid, so repeat them to show everything at once.
    if (bucket === "bank" && !is("Savings") && !v.maturityDate) next.maturityDate ??= "Enter the maturity date";
    if (bucket === "bank" && is("SGB") && !v.bondValue.trim()) next.bondValue ??= "Enter today's value of the bond";
    if (each) for (const k of ["buyDate", "priceOn"]) if (v[k] > today) next[k] = "This date is in the future";
    if (sip && !next.sipStart && !sipDates.length) next.sipStart = "No instalment has gone out yet";
    if (monthsError) next.months = monthsError;
    setErrors(next);
    const first = Object.keys(next)[0];
    requestAnimationFrame(() => document.getElementById(`f-${first}`)?.focus());
  }

  async function pickFund(h: FundHit) {
    const picked = String(h.schemeCode);
    setV((x) => ({ ...x, schemeName: h.schemeName.slice(0, 120), amfiCode: picked, category: categoryOf("", h.schemeName).category }));
    setFund({ busy: true });
    try {
      const past = await fundHistory(picked);
      const last = past.points[past.points.length - 1];
      setV((x) => (x.amfiCode === picked ? { ...x, category: categoryOf(past.category, h.schemeName).category } : x));
      setFund({ busy: false, nav: { code: picked, price: last.nav, date: last.date } });
    } catch { setFund({ busy: false }); }
  }
  async function workOutUnits() {
    const monthly = num(v.sipMonthly);
    if (!monthly || !(monthly > 0) || !sipDates.length) return setFund({ ...fund, error: "Enter the monthly amount and the first date." });
    setFund({ ...fund, busy: true, error: undefined });
    try {
      const past = await fundHistory(code);
      const lots = sipUnits(past, sipDates, monthly);
      const last = past.points[past.points.length - 1];
      if (!lots) return setFund({ busy: false, error: "This fund has no NAV for some of those dates. Check the first date." });
      const total = String(round(lots.reduce((a, b) => a + b, 0), 3));
      setV((x) => ({ ...x, units: total }));
      setFound({ key: [v.amfiCode, v.sipMonthly, v.sipStart, v.sipEnd, total].join("|"), lots: lots.map((u) => round(u, 4)) });
      setFund({ busy: false, nav: { code, price: last.nav, date: last.date } });
    } catch (e) { setFund({ busy: false, error: errorText(e) }); }
  }
  const missed = old ? instalmentsSince(old, today) : 0;

  const text = (key: string, label: string, o: { hint?: string; numeric?: boolean; type?: string; wide?: boolean } = {}) => (
    <Field id={`f-${key}`} label={label} hint={o.hint} error={errors[key]} className={o.wide ? "sm:col-span-2" : ""}>
      {(a) => <Input {...a} type={o.type ?? "text"} inputMode={o.numeric ? "decimal" : undefined} autoComplete="off" value={v[key]} onChange={set(key)} />}
    </Field>
  );
  const choice = (key: string, label: string, options: readonly (string | { value: string; label: string })[]) => (
    <Field id={`f-${key}`} label={label} error={errors[key]}>
      {(a) => (
        <Select {...a} value={v[key]} onChange={set(key)}>
          {options.map((o) => (typeof o === "string" ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
        </Select>
      )}
    </Field>
  );

  const noun = { bank: "bank scheme", mutualFund: "mutual fund", crypto: "crypto holding", insurance: "insurance policy", other: "retirement, gold or shares" }[bucket];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={`${holding ? "Edit" : "Add"} ${noun}`} description="Saved only in this browser. Leave out PAN, phone and account numbers.">
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {bucket === "bank" && <>
          {choice("schemeType", "Scheme type", BANK_SCHEME_TYPES)}
          {text("bankName", "Bank or issuer name")}
          {text("principal", is("RD") ? "Monthly instalment (₹)" : is("PPF", "SSY", "Savings") ? "Balance on the start date (₹)" : "Amount invested (₹)", { numeric: true })}
          {text("ratePct", "Interest rate (% a year)", { numeric: true, hint: schemeRate(v.schemeType) })}
          {text("startDate", is("PPF", "SSY", "Savings") ? "Balance as of" : "Start date", { type: "date" })}
          {!is("Savings") && text("maturityDate", "Maturity date", { type: "date" })}
          {is("SGB") && text("bondValue", "Value today (₹)", { numeric: true, hint: "From your demat or the exchange price" })}
          {!is("PPF", "SSY") && choice("taxSlabPct", "Tax slab", [{ value: "", label: "Use my slab from Assumptions" }, ...TAX_SLABS.map((s) => ({ value: String(s), label: `${s}%` }))])}
          {is("SGB") && <Checkbox className="sm:col-span-2" label="Allotted to me at the original issue, not bought on the exchange" checked={v.originalSubscriber === "yes"} onChange={(e) => setV((x) => ({ ...x, originalSubscriber: e.target.checked ? "yes" : "" }))} />}
        </>}
        {bucket === "mutualFund" && <>
          {!holding && <div className="sm:col-span-2"><p className="mb-1 text-sm font-medium">Find your fund</p><FundSearch picked={[code]} onPick={(h) => void pickFund(h)} action="Use" pickedText="In use" closeOnPick /></div>}
          {text("schemeName", "Scheme name", { wide: true })}
          {choice("category", "Category", MF_CATEGORIES)}
          {choice("plan", "How you invested", [...(old?.lots ? [{ value: "statement", label: "As in my statement" }] : []), { value: "once", label: "One payment" }, { value: "sip", label: "Monthly SIP" }])}
          {statement ? <Field id="f-lots" label="Purchases" hint="Import a newer statement to update these">{(a) => <Input {...a} value={`${statement.length}, ${formatInr(old!.invested)} in all`} readOnly />}</Field> : sip ? <>
            {text("sipMonthly", "Monthly amount (₹)", { numeric: true, hint: "If it changed midway, add each amount as its own entry" })}
            {text("sipStart", "First instalment", { type: "date" })}
            {text("sipEnd", "Last instalment, if stopped", { type: "date" })}
            <Field id="f-sipInvested" label="Paid in so far (₹)" hint={sipDates.length ? `${sipDates.length} instalment${sipDates.length === 1 ? "" : "s"} up to today` : "Worked out from the dates"}>{(a) => <Input {...a} value={sipInvested ? formatInr(sipInvested) : ""} readOnly />}</Field>
          </> : <>
            {text("months", "Held for (months)", { numeric: true })}
            {text("invested", "Invested amount (₹)", { numeric: true })}
          </>}
          {statement ? <Field id="f-units" label="Units">{(a) => <Input {...a} value={v.units} readOnly />}</Field> : text("units", "Units", { numeric: true, hint: missed ? `${missed} instalment${missed === 1 ? "" : "s"} since the last update, so enter the new total` : "From your statement. With a fund picked above, value follows the daily NAV" })}
          {fundNow
            ? <Field id="f-currentValue" label="Current value (₹)" hint={`At the NAV of ${formatDate(fundNow.date)}`}>{(a) => <Input {...a} value={formatInr(fundNow.value)} readOnly />}</Field>
            : text("currentValue", "Current value (₹)", { numeric: true })}
          {sip && code && (
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <Button variant="outline" size="sm" disabled={fund.busy} onClick={() => void workOutUnits()}>{fund.busy && <LoaderCircle className="animate-spin" />}Work out units from past NAVs</Button>
              <p aria-live="polite" className={`text-xs ${fund.error ? "text-rose-700" : "text-muted-foreground"}`}>{fund.error ?? (found?.key === sipKey ? "Done. Compare with your statement, which is always right." : "For when you do not have the statement at hand.")}</p>
            </div>
          )}
          {text("amfiCode", "AMFI code (optional)", { numeric: true, hint: "Filled in for you when you find the fund by name" })}
        </>}
        {bucket === "crypto" && <>
          {v.coinId
            ? <Field id="f-symbol" label="Token" className="sm:col-span-2">{(a) => <Input {...a} value={`${v.symbol} (${v.coinId})`} readOnly />}</Field>
            : choice("symbol", "Token", TOKEN_SYMBOLS)}
          {text("quantity", "Quantity", { numeric: true })}
          {text("buyPrice", "Average buy price per token", { numeric: true })}
          {choice("buyCurrency", "Price currency", ["INR", "USDT"])}
          {choice("venue", "Held on", CRYPTO_VENUES)}
          {text("months", "Held for (months)", { numeric: true })}
        </>}
        {bucket === "crypto" && !v.coinId && <p className="text-xs text-muted-foreground sm:col-span-2">Other tokens: find them under Explore, then choose Add.</p>}
        {bucket === "insurance" && <>
          {text("policyName", "Policy name", { wide: true, hint: "Leave out pure term cover: it protects your family and has no maturity value" })}
          {choice("policyType", "Policy type", [{ value: POLICY_TYPES[0], label: "Endowment, money-back or whole life" }, { value: POLICY_TYPES[1], label: "ULIP" }])}
          {text("annualPremium", "Premium a year (₹)", { numeric: true })}
          {text("premiumYears", "Years of premium in total", { numeric: true })}
          {text("sumAssured", "Sum assured (₹)", { numeric: true })}
          {text("startDate", "Policy start date", { type: "date" })}
          {text("maturityDate", "Maturity date", { type: "date" })}
          {text("maturityAmount", "Expected maturity amount (₹)", { numeric: true, hint: "From the benefit illustration, bonuses included. For money-back plans, add up all payouts" })}
          {text("surrenderValue", "Surrender value today (₹)", { numeric: true, hint: "From the insurer. Enter 0 if there is none yet" })}
        </>}
        {bucket === "other" && <>
          {choice("kind", "Kind", OTHER_KINDS)}
          {text("name", each ? "Company or ETF" : "Name", { hint: each ? undefined : "A plain label, such as Gold coins" })}
          {v.kind === "Shares and equity ETFs" && holding?.bucket === "other" && !holding.quantity && choice("shareMode", "How to enter it", [{ value: "total", label: "One total for all shares" }, { value: "each", label: "One company or ETF" }])}
          {each && <>
            {choice("sector", "Sector", SECTORS)}
            {text("quantity", "Number of shares", { numeric: true })}
            {text("buyPrice", "Average buy price (₹)", { numeric: true })}
            {text("lastPrice", "Price now (₹)", { numeric: true, hint: "From your broker's app. Prices are not live here" })}
            {text("buyDate", "Buy date", { type: "date" })}
            {text("priceOn", "Date of that price", { type: "date" })}
            <Checkbox className="sm:col-span-2" label="I work for this company" checked={v.employer === "yes"} onChange={(e) => setV((x) => ({ ...x, employer: e.target.checked ? "yes" : "" }))} />
            <p className="text-xs text-muted-foreground sm:col-span-2">Bought at different times? Add each purchase as its own entry, so the tax is right. Futures, options and intraday trading are not covered: losses there can be larger than the money put in, and they are taxed differently.</p>
          </>}
          {!each && text("invested", contributes ? "Total put in (₹)" : "Invested amount (₹)", { numeric: true })}
          {gold && text("grams", "Weight (grams)", { numeric: true, hint: "With a weight, the value follows the gold price" })}
          {gold && choice("purity", "Purity", GOLD_PURITIES.map((p) => ({ value: String(p), label: `${p}K` })))}
          {!each && (goldNow === null
            ? text("currentValue", "Value today (₹)", { numeric: true })
            : <Field id="f-currentValue" label="Value today (₹)" hint="International price. Local jewellers' prices differ">{(a) => <Input {...a} value={formatInr(goldNow)} readOnly />}</Field>)}
          {contributes && text("ratePct", "Yearly return (%)", { numeric: true, hint: v.kind === "EPF" ? `EPF paid ${RATES.epf.rate}% for ${RATES.epf.period}` : "From your NPS statement" })}
          {!each && text("months", "Held for (months)", { numeric: true })}
        </>}
        {choice("owner", "Whose is it?", OWNERS.map((o) => ({ value: o, label: o === "Self" ? "Mine" : o })))}
        <div aria-live="polite" className="empty:hidden sm:col-span-2">
          {warnings.length > 0 && <div className="rounded-xl bg-muted p-4"><p className="mb-2 font-semibold">{holding ? "Before you save" : "Before you add"}</p><CautionList items={warnings} /></div>}
        </div>
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit">Save</Button>
        </div>
      </form>
    </Dialog>
  );
}
