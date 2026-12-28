"use client";
import { ArrowLeft } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { draftCautions, type Caution } from "@/lib/cautions";
import { addMonths } from "@/lib/dates";
import { formatInr, formatPct } from "@/lib/format";
import { analyzePortfolio, goldValue } from "@/lib/mathEngine";
import { RATES, typicalFdRate } from "@/lib/rates";
import { TOKEN_SYMBOLS } from "@/lib/tokens";
import { MF_CATEGORIES, type GoldPurity, type Holding, type HoldingValuation, type PriceBook, type Settings } from "@/lib/types";
import { holdingSchema } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { BankIcon, CryptoIcon, FundIcon, GoldIcon, InsuranceIcon, RetireIcon, SavingsIcon } from "./icons";
import { CautionList } from "./Cautions";
import { Return } from "./shared";

type Kind = "fd" | "savings" | "fund" | "crypto" | "epf" | "gold";
type F = { key: string; label: string; hint?: string; options?: readonly string[]; date?: boolean; text?: boolean };

const KINDS: { id: Kind | "more"; label: string; Icon: typeof BankIcon }[] = [
  { id: "fd", label: "Fixed deposit", Icon: BankIcon }, { id: "savings", label: "Savings account", Icon: SavingsIcon },
  { id: "fund", label: "Mutual fund", Icon: FundIcon }, { id: "crypto", label: "Crypto", Icon: CryptoIcon },
  { id: "epf", label: "EPF", Icon: RetireIcon }, { id: "gold", label: "Gold", Icon: GoldIcon },
  { id: "more", label: "LIC policy", Icon: InsuranceIcon },
];
const HELD = { key: "months", label: "Held for (months)" };
const FIELDS: Record<Kind, F[]> = {
  fd: [{ key: "name", label: "Bank name", text: true }, { key: "amount", label: "Amount (₹)" }, { key: "rate", label: "Interest rate (% a year)" }, { key: "maturity", label: "Maturity date", date: true }],
  savings: [{ key: "name", label: "Bank name", text: true }, { key: "amount", label: "Balance (₹)" }, { key: "rate", label: "Interest rate (% a year)" }],
  fund: [{ key: "name", label: "Fund name", text: true }, { key: "category", label: "Category", options: MF_CATEGORIES }, { key: "amount", label: "Amount invested (₹)" }, { key: "value", label: "Value today (₹)" }, HELD],
  crypto: [{ key: "symbol", label: "Token", options: TOKEN_SYMBOLS }, { key: "quantity", label: "Quantity" }, { key: "price", label: "Average buy price (₹)" }, HELD],
  epf: [{ key: "amount", label: "Total put in (₹)" }, { key: "value", label: "Balance today (₹)" }, HELD],
  gold: [{ key: "amount", label: "Amount paid (₹)" }, { key: "grams", label: "Weight (grams)", hint: "The value then follows the gold price" }, { key: "purity", label: "Purity", options: ["24K", "22K", "18K"] }, HELD],
};
/** Schema field -> the box it came from. */
const BOX: Record<string, string> = { bankName: "name", schemeName: "name", principal: "amount", invested: "amount", currentValue: "value", ratePct: "rate", maturityDate: "maturity", buyPrice: "price", purchaseDate: "months" };
const num = (s: string | undefined) => (s?.trim() ? Number(s.replace(/[₹,\s%]/g, "")) : null);

const grade = (s: string) => Number.parseInt(s, 10) as GoldPurity;

function build(kind: Kind, v: Record<string, string>, today: string, prices: PriceBook): unknown {
  const id = crypto.randomUUID();
  const months = num(v.months);
  const purchaseDate = months !== null && Number.isInteger(months) && months >= 0 && months <= 600 ? addMonths(today, -months) : "";
  const bank = { id, bucket: "bank", bankName: v.name ?? "", principal: num(v.amount), ratePct: num(v.rate), startDate: today, taxSlabPct: null, currentValue: null, originalSubscriber: false };
  switch (kind) {
    case "fd": return { ...bank, schemeType: "FD", maturityDate: v.maturity || null };
    case "savings": return { ...bank, schemeType: "Savings", maturityDate: null };
    case "fund": return { id, bucket: "mutualFund", schemeName: v.name ?? "", amfiCode: null, category: v.category, invested: num(v.amount), currentValue: num(v.value), units: null, purchaseDate };
    case "crypto": return { id, bucket: "crypto", symbol: v.symbol, coinId: null, quantity: num(v.quantity), buyPrice: num(v.price), buyCurrency: "INR", venue: "Indian exchange", purchaseDate };
    default: return { id, bucket: "other", kind: kind === "epf" ? "EPF" : "Gold", name: kind === "epf" ? "Provident fund" : "Gold", invested: num(v.amount), currentValue: kind === "epf" ? num(v.value) : goldValue({ kind: "Gold", grams: num(v.grams), purity: grade(v.purity) }, prices) ?? num(v.amount), ratePct: kind === "epf" ? RATES.epf.rate : null, purchaseDate, ...(kind === "gold" ? { grams: num(v.grams) ?? 0, purity: grade(v.purity) } : {}) };
  }
}

interface Props { today: string; holdings: readonly Holding[]; settings: Settings; prices: PriceBook; onSave(h: Holding): void; onMore(): void; onClose(): void }

export function GuidedStart({ today, holdings, settings, prices, onSave, onMore, onClose }: Props) {
  const [kind, setKind] = useState<Kind | null>(null);
  const [v, setV] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<Caution[]>([]);
  const [result, setResult] = useState<HoldingValuation | null>(null);
  const step = result ? 3 : kind ? 2 : 1;

  function choose(id: Kind | "more") {
    if (id === "more") return onMore();
    setKind(id);
    setErrors({});
    setV({ category: "Flexi Cap", symbol: "BTC", purity: "24K", rate: id === "fd" ? String(typicalFdRate(3)) : id === "savings" ? "2.5" : "", maturity: id === "fd" ? addMonths(today, 36) : "" });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = holdingSchema.safeParse(build(kind!, v, today, prices));
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const i of parsed.error.issues) { const k = BOX[String(i.path[0])] ?? String(i.path[0]); next[k] ??= k === "months" ? "Enter whole months, such as 18" : i.message; }
      setErrors(next);
      const first = FIELDS[kind!].find((f) => next[f.key]);
      return requestAnimationFrame(() => first && document.getElementById(`g-${first.key}`)?.focus());
    }
    setWarnings(draftCautions(parsed.data, { holdings, settings, prices, today }));
    onSave(parsed.data);
    setResult(analyzePortfolio({ version: 1, settings, holdings: [parsed.data] }, prices, today).holdings[0]);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={step === 1 ? "What do you own?" : step === 2 ? `Your ${KINDS.find((k) => k.id === kind)!.label.toLowerCase().replace("epf", "EPF")}` : "Here is what it really earns"} description={step === 1 ? "Pick one to start. You can add the rest later." : step === 2 ? "Saved only in this browser. Rough figures are fine." : undefined}>
      <div aria-hidden className="mb-5 flex gap-1.5">{[1, 2, 3].map((s) => <span key={s} className={cn("h-1 flex-1 rounded-full transition-colors duration-300", s <= step ? "bg-primary" : "bg-muted")} />)}</div>
      {step === 1 && (
        <ul className="settle grid grid-cols-2 gap-3 sm:grid-cols-3">
          {KINDS.map(({ id, label, Icon }) => (
            <li key={id}><button type="button" onClick={() => choose(id)} className="flex h-full w-full flex-col items-start gap-3 rounded-xl border p-4 text-left font-medium transition-colors hover:border-input hover:bg-muted"><Icon className="size-7" />{label}</button></li>
          ))}
        </ul>
      )}
      {step === 2 && (
        <form key={kind} noValidate onSubmit={submit} className="settle grid gap-4 sm:grid-cols-2">
          {FIELDS[kind!].map((f) => (
            <Field key={f.key} id={`g-${f.key}`} label={f.label} hint={f.hint} error={errors[f.key]}>
              {(a) => f.options
                ? <Select {...a} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}>{f.options.map((o) => <option key={o}>{o}</option>)}</Select>
                : <Input {...a} type={f.date ? "date" : "text"} inputMode={f.text || f.date ? undefined : "decimal"} autoComplete="off" value={v[f.key] ?? ""} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />}
            </Field>
          ))}
          <div className="flex justify-between gap-2 pt-2 sm:col-span-2">
            <Button variant="ghost" onClick={() => setKind(null)}><ArrowLeft />Back</Button>
            <Button type="submit">Show me</Button>
          </div>
        </form>
      )}
      {result && (
        <div className="settle">
          <dl className="num divide-y rounded-xl border px-4">
            {[["Worth now", formatInr(result.value)], [result.annualised ? "Before tax, a year" : "Before tax, so far", formatPct(result.preTaxPct)], ["After tax", formatPct(result.postTaxPct)]].map(([l, x]) => <div key={l} className="flex justify-between gap-4 py-3"><dt>{l}</dt><dd className="font-semibold">{x}</dd></div>)}
            <div className="flex justify-between gap-4 py-3"><dt>After tax and {formatPct(settings.inflationPct)} inflation</dt><dd className="text-xl font-semibold"><Return pct={result.realPct} /></dd></div>
          </dl>
          <CautionList className="mt-4" items={warnings.slice(0, 3)} />
          <p className="mt-3 text-sm text-muted-foreground">{result.notes[0]}</p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => { setResult(null); setKind(null); }}>Add another</Button>
            <Button onClick={onClose}>See my portfolio</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
