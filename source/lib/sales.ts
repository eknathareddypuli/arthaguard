/**
 * What was sold, and the tax on it. Rules: Income-tax Act 2025, sections 108 and 111 for losses.
 * Everything is worked out one tax year and one person at a time, as a return is.
 */
import { dueDates, taxYearOf } from "./advanceTax";
import { addMonths } from "./dates";
import { effectiveTaxPct, fundLots, ownerOf } from "./mathEngine";
import { TAX_RULES } from "./taxRules";
import type { BucketId, Holding, IsoDate, Owner, Portfolio, Sale, SaleKind } from "./types";

export type SaleClass = "equityShort" | "equityLong" | "slab" | "otherLong" | "crypto";
export const CLASS_NAMES: Record<SaleClass, string> = {
  equityShort: "Shares and equity funds, within a year", equityLong: "Shares and equity funds, held longer",
  slab: "Debt funds, hybrid funds and gold, taxed at your slab", otherLong: "Debt funds, hybrid funds and gold, held long", crypto: "Crypto",
};

/** Long term means more than the months given, so the last day still counts as short. */
export function saleClass(s: Pick<Sale, "kind" | "boughtOn" | "on">): SaleClass {
  const over = (months: number) => addMonths(s.boughtOn, months) < s.on;
  switch (s.kind) {
    case "Crypto": return "crypto";
    case "Shares or equity fund": return over(TAX_RULES.equity.longTermMonths) ? "equityLong" : "equityShort";
    case "Debt fund": return s.boughtOn < TAX_RULES.debtFundSlabFrom && over(TAX_RULES.nonEquity.longTermMonths) ? "otherLong" : "slab";
    case "Hybrid fund": return over(TAX_RULES.nonEquity.longTermMonths) ? "otherLong" : "slab";
    case "Gold fund, gold ETF or SGB": return over(TAX_RULES.goldFund.longTermMonths) ? "otherLong" : "slab";
    case "Gold jewellery or coins": return over(TAX_RULES.physicalGold.longTermMonths) ? "otherLong" : "slab";
  }
}
export const gainOf = (s: Pick<Sale, "cost" | "proceeds">) => s.proceeds - s.cost;

type Four = Exclude<SaleClass, "crypto">;
const FOUR: readonly Four[] = ["equityShort", "equityLong", "slab", "otherLong"];
export interface GainsReport {
  year: number; rows: (Sale & { gain: number; cls: SaleClass })[];
  /** Gains less losses in each kind, before losses move between kinds. */
  net: Record<Four, number>;
  /** After losses are set off, and before the yearly tax-free amount. */
  left: Record<Four, number>;
  exemptUsed: number; exemptLeft: number;
  crypto: { gains: number; losses: number; tds: number };
  carryShort: number; carryLong: number;
  parts: { label: string; tax: number }[]; tax: number;
  /** Net gains by the periods a return asks for. */
  periods: { from: IsoDate; to: IsoDate; net: Record<SaleClass, number> }[];
}
export interface GainsOptions { year: number; owner?: Owner; slabPct: number; oldShort?: number; oldLong?: number }

export function gainsReport(sales: readonly Sale[] | undefined, o: GainsOptions): GainsReport {
  const rows = (sales ?? []).filter((s) => taxYearOf(s.on) === o.year && ownerOf(s) === (o.owner ?? "Self")).map((s) => ({ ...s, gain: gainOf(s), cls: saleClass(s) })).sort((a, b) => (a.on < b.on ? -1 : 1));
  const sumOf = (xs: readonly { gain: number }[]) => xs.reduce((t, x) => t + x.gain, 0);
  const net = Object.fromEntries(FOUR.map((c) => [c, sumOf(rows.filter((r) => r.cls === c))])) as Record<Four, number>;
  const left = Object.fromEntries(FOUR.map((c) => [c, Math.max(0, net[c])])) as Record<Four, number>;
  let long = Math.max(0, -net.equityLong) + Math.max(0, -net.otherLong) + (o.oldLong ?? 0);
  let short = Math.max(0, -net.equityShort) + Math.max(0, -net.slab) + (o.oldShort ?? 0);
  const use = (pool: number, c: Four) => { const n = Math.min(pool, left[c]); left[c] -= n; return pool - n; };
  // A long-term loss meets long-term gains only. Gains with a tax-free amount come last.
  for (const c of ["otherLong", "equityLong"] as const) long = use(long, c);
  const byRate: Four[] = o.slabPct >= TAX_RULES.equity.shortTermPct ? ["slab", "equityShort"] : ["equityShort", "slab"];
  for (const c of [...byRate, "otherLong", "equityLong"] as Four[]) short = use(short, c);
  const exempt = TAX_RULES.equity.annualExemptionInr;
  const exemptUsed = Math.min(exempt, left.equityLong);
  const coins = rows.filter((r) => r.cls === "crypto");
  const crypto = { gains: coins.reduce((t, r) => t + Math.max(0, r.gain), 0), losses: coins.reduce((t, r) => t + Math.max(0, -r.gain), 0), tds: coins.reduce((t, r) => t + (r.tds ?? 0), 0) };
  const at = (pct: number) => effectiveTaxPct(pct, true) / 100;
  const parts = [
    { label: CLASS_NAMES.equityShort, tax: left.equityShort * at(TAX_RULES.equity.shortTermPct) },
    { label: CLASS_NAMES.equityLong, tax: (left.equityLong - exemptUsed) * at(TAX_RULES.equity.longTermPct) },
    { label: CLASS_NAMES.slab, tax: left.slab * at(o.slabPct) },
    { label: CLASS_NAMES.otherLong, tax: left.otherLong * at(TAX_RULES.nonEquity.longTermPct) },
    { label: "Crypto, on gains only", tax: crypto.gains * at(TAX_RULES.crypto.gainsPct) },
  ];
  const ends = [...dueDates(o.year).map((d) => d.date), `${o.year + 1}-03-31`];
  const periods = ends.map((to, i) => {
    const from = i ? new Date(Date.parse(ends[i - 1]) + 86_400_000).toISOString().slice(0, 10) : `${o.year}-04-01`;
    const inside = rows.filter((r) => r.on >= from && r.on <= to);
    return { from, to, net: Object.fromEntries([...FOUR, "crypto" as const].map((c) => [c, sumOf(inside.filter((r) => r.cls === c).map((r) => (c === "crypto" ? { gain: Math.max(0, r.gain) } : r)))])) as Record<SaleClass, number> };
  });
  return { year: o.year, rows, net, left, exemptUsed, exemptLeft: exempt - exemptUsed, crypto, carryShort: short, carryLong: long, parts, tax: parts.reduce((t, p) => t + p.tax, 0), periods };
}

/* ---------- selling part of a listed holding ---------- */

export function saleKindOf(h: Holding): SaleKind | null {
  switch (h.bucket) {
    case "crypto": return "Crypto";
    case "mutualFund": return h.category === "Debt" ? "Debt fund" : h.category === "Other Hybrid" ? "Hybrid fund" : "Shares or equity fund";
    case "bank": return h.schemeType === "SGB" ? "Gold fund, gold ETF or SGB" : null;
    case "other": return h.kind === "Shares and equity ETFs" ? "Shares or equity fund" : h.kind === "Gold ETF or fund" ? "Gold fund, gold ETF or SGB" : h.kind === "Gold" ? "Gold jewellery or coins" : null;
    case "insurance": return null;
  }
}
/** Units, shares, coins or grams held, when they are known. */
export function countOf(h: Holding): { n: number; word: string } | null {
  if (h.bucket === "crypto") return { n: h.quantity, word: h.symbol };
  if (h.bucket === "mutualFund") return h.units ? { n: h.units, word: "units" } : null;
  if (h.bucket === "other") return h.quantity ? { n: h.quantity, word: "shares" } : h.grams ? { n: h.grams, word: "grams" } : null;
  return null;
}
export interface Sold { on: IsoDate; share: number; proceeds: number; tds?: number }
/** First in, first out, as the tax rules ask. Returns the lines of the sale and what is still held. */
export function sellFrom(h: Holding, v: { value: number; invested: number; label: string }, s: Sold, today: IsoDate, newId: () => string): { sales: Sale[]; rest: Holding | null; /** More was sold than had been bought by that day. */ short?: boolean } {
  const kind = saleKindOf(h);
  if (!kind) return { sales: [], rest: h };
  const share = Math.min(1, s.share);
  const all = h.bucket === "mutualFund" ? fundLots(h, v.value, today) : [{ date: h.bucket === "bank" ? h.startDate : (h as { purchaseDate: IsoDate }).purchaseDate, invested: v.invested, value: v.value }];
  const lots = [...all].sort((a, b) => (a.date < b.date ? -1 : 1));
  const total = lots.reduce((t, l) => t + l.value, 0) || 1;
  let need = share;
  const used: { date: IsoDate; cost: number; part: number }[] = [];
  const kept: { date: IsoDate; units: number; cost: number }[] = [];
  const units = h.bucket === "mutualFund" ? (h.units ?? v.value) : 1;
  for (const l of lots) {
    const part = l.value / total;
    const take = l.date > s.on ? 0 : share >= 1 - 1e-9 ? part : Math.min(part, need);
    need -= take;
    if (take > 1e-12) used.push({ date: l.date, cost: part > 0 ? (l.invested * take) / part : l.invested, part: take });
    if (part - take > 1e-9) kept.push({ date: l.date, units: units * (part - take), cost: (l.invested * (part - take)) / part });
  }
  if (need > 1e-6) return { sales: [], rest: h, short: true };
  const groups = new Map<SaleClass, typeof used>();
  for (const u of used) { const c = saleClass({ kind, boughtOn: u.date, on: s.on }); groups.set(c, [...(groups.get(c) ?? []), u]); }
  const sales = [...groups.values()].map((g): Sale => {
    const part = g.reduce((t, x) => t + x.part, 0) / share;
    return {
      id: newId(), kind, name: v.label, on: s.on, boughtOn: g[0].date, cost: g.reduce((t, x) => t + x.cost, 0), proceeds: s.proceeds * part,
      ...(h.owner ? { owner: h.owner } : {}), ...(s.tds && kind === "Crypto" ? { tds: s.tds * part } : {}), ...(g.length > 1 ? { lots: g.length } : {}), tookOff: { bucket: h.bucket, on: today },
    };
  });
  if (share >= 1 - 1e-9) return { sales, rest: null };
  const f = 1 - share;
  const cost = kept.reduce((t, k) => t + k.cost, 0);
  if (h.bucket === "mutualFund") {
    const { sip: _plan, lots: _old, ...plain } = h;
    const many = h.lots || h.sip;
    return { sales, rest: { ...plain, purchaseDate: kept[0].date, invested: cost, currentValue: h.currentValue * f, units: h.units === null ? null : h.units * f, ...(many ? { lots: kept } : {}) } };
  }
  if (h.bucket === "crypto") return { sales, rest: { ...h, quantity: h.quantity * f } };
  if (h.bucket === "bank") return { sales, rest: { ...h, principal: h.principal * f, currentValue: h.currentValue === null ? null : h.currentValue * f } };
  if (h.bucket === "other") return { sales, rest: { ...h, invested: h.invested * f, currentValue: h.currentValue * f, ...(h.quantity ? { quantity: h.quantity * f } : {}), ...(h.grams ? { grams: h.grams * f } : {}) } };
  return { sales, rest: h };
}

/** Profit that left with holdings sold between two records. */
export function takenGains(sales: readonly Sale[] | undefined, from: IsoDate, to: IsoDate): Partial<Record<BucketId, number>> {
  const out: Partial<Record<BucketId, number>> = {};
  for (const s of sales ?? []) if (s.tookOff && s.tookOff.on > from && s.tookOff.on <= to) out[s.tookOff.bucket] = (out[s.tookOff.bucket] ?? 0) + gainOf(s);
  return out;
}
/** Long-term equity gains already taken this tax year, which use up the tax-free amount. */
export const exemptionUsed = (sales: readonly Sale[] | undefined, owner: Owner, today: IsoDate) => gainsReport(sales, { year: taxYearOf(today), owner, slabPct: 30 }).exemptUsed;

/* ---------- one person, one year ---------- */

export const person = (p: Portfolio, o: Owner) => (o === "Self" ? p.settings.taxSlabPct : (p.settings.slabs?.[o] ?? p.settings.taxSlabPct));
/** The report for one person and year, with old losses for the visitor alone. */
export function reportFor(p: Portfolio, year: number, owner: Owner = "Self"): GainsReport {
  const old = owner === "Self" && p.oldLosses?.year === year ? p.oldLosses : null;
  return gainsReport(p.sales, { year, owner, slabPct: person(p, owner), oldShort: old?.short, oldLong: old?.long });
}

/** Tax still owed on sales made by a day, after TDS on them. An instalment does not cover a gain that came later. */
export const owedBy = (p: Portfolio, year: number) => (day: string) => { const r = reportFor({ ...p, sales: (p.sales ?? []).filter((s) => s.on <= day) }, year); return r.tax - r.crypto.tds; };

/* ---------- files for a CA ---------- */

const cell = (x: string | number) => { const t = typeof x === "number" ? String(Math.round(x * 100) / 100) : /^[=+\-@\t\r]/.test(x) ? `'${x}` : x; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const csv = (rows: readonly (string | number)[][]) => "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
export const gainsCsv = (r: GainsReport) => csv([["Name", "Kind", "Bought on", "Purchases", "Sold on", "Cost", "Received", "Gain", "Taxed as"], ...r.rows.filter((x) => x.cls !== "crypto").map((x) => [x.name, x.kind, x.boughtOn, x.lots ?? 1, x.on, x.cost, x.proceeds, x.gain, CLASS_NAMES[x.cls]])]);
/** The columns of Schedule VDA. A loss is shown as nil income, as the form asks. */
export const cryptoCsv = (r: GainsReport) => csv([["Token", "Date of acquisition", "Date of transfer", "Head", "Cost of acquisition", "Consideration received", "Income (nil if loss)", "TDS cut"], ...r.rows.filter((x) => x.cls === "crypto").map((x) => [x.name, x.boughtOn, x.on, "Capital gain", x.cost, x.proceeds, Math.max(0, x.gain), x.tds ?? 0])]);
