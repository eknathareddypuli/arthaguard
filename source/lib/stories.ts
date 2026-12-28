/** Maths behind the stress test and the lock-in timeline. */
import { addMonths, daysBetween, monthsBetween } from "./dates";
import { BUCKET_ORDER, isEquityTaxed } from "./mathEngine";
import { TAX_RULES } from "./taxRules";
import type { BucketId, Holding, HoldingValuation, IsoDate, MfCategory } from "./types";

export interface Shock { shares: number; crypto: number; gold: number }
export const SCENARIOS: readonly { id: string; label: string; shock: Shock }[] = [
  { id: "crypto", label: "Crypto falls 50%", shock: { shares: 0, crypto: 50, gold: 0 } },
  { id: "shares", label: "Shares fall 30%", shock: { shares: 30, crypto: 0, gold: 0 } },
  { id: "gold", label: "Gold falls 20%", shock: { shares: 0, crypto: 0, gold: 20 } },
  { id: "all", label: "All three at once", shock: { shares: 30, crypto: 50, gold: 20 } },
];

/** Rough share of each fund type held in company shares. */
export const FUND_SHARES: Record<MfCategory, number> = { "Large Cap": 1, "Flexi Cap": 1, "Mid Cap": 1, "Small Cap": 1, "Equity Hybrid": 0.7, "Other Hybrid": 0.3, Debt: 0 };

export function fallPct(h: Holding, s: Shock): number {
  switch (h.bucket) {
    case "crypto": return s.crypto;
    case "mutualFund": return s.shares * FUND_SHARES[h.category];
    case "insurance": return h.policyType === "ULIP" ? s.shares * 0.7 : 0;
    case "bank": return h.schemeType === "SGB" ? s.gold : 0;
    case "other": return h.kind === "Shares and equity ETFs" ? s.shares : h.kind === "NPS" ? s.shares * 0.5 : h.kind === "EPF" ? 0 : s.gold;
  }
}

export interface StressResult { before: number; after: number; buckets: { bucket: BucketId; before: number; after: number }[] }

export function stress(holdings: readonly Holding[], values: readonly HoldingValuation[], shock: Shock): StressResult {
  const byId = new Map(values.map((v) => [v.id, v.value]));
  const rows = holdings.map((h) => {
    const before = byId.get(h.id) ?? 0;
    return { bucket: h.bucket, before, after: before * (1 - fallPct(h, shock) / 100) };
  });
  const add = (f: (r: (typeof rows)[number]) => number, b?: BucketId) => rows.reduce((s, r) => s + (b && r.bucket !== b ? 0 : f(r)), 0);
  return {
    before: add((r) => r.before), after: add((r) => r.after),
    buckets: BUCKET_ORDER.map((b) => ({ bucket: b, before: add((r) => r.before, b), after: add((r) => r.after, b) })).filter((b) => b.before > 0),
  };
}

export interface TimelineEvent { id: string; date: IsoDate; bucket: BucketId; label: string; what: string; value: number; kind: "free" | "tax" }

export function timeline(holdings: readonly Holding[], values: readonly HoldingValuation[], today: IsoDate) {
  const byId = new Map(values.map((v) => [v.id, v]));
  const events: TimelineEvent[] = [];
  let reachable = 0;
  const undated: HoldingValuation[] = [];
  for (const h of holdings) {
    const v = byId.get(h.id);
    if (!v) continue;
    const base = { id: h.id, bucket: h.bucket, label: v.label, value: v.value };
    if (v.liquidity !== "locked") {
      reachable += v.value;
      if (h.bucket === "mutualFund" && !h.sip && !((h.lots?.length ?? 0) > 1) && isEquityTaxed(h.category) && monthsBetween(h.purchaseDate, today) < TAX_RULES.equity.longTermMonths) {
        events.push({ ...base, date: addMonths(h.purchaseDate, TAX_RULES.equity.longTermMonths), what: "long-term tax rate starts after this date", kind: "tax" });
      }
    } else if ("maturityDate" in h && h.maturityDate) events.push({ ...base, date: h.maturityDate, what: h.bucket === "insurance" ? "policy matures" : `${v.subType} matures`, kind: "free" });
    else undated.push(v);
  }
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { reachable, events, undated };
}

export function fromNow(date: IsoDate, today: IsoDate): string {
  const m = monthsBetween(today, date);
  if (m < 1) { const d = daysBetween(today, date); return d <= 0 ? "Today" : `In ${d} day${d === 1 ? "" : "s"}`; }
  if (m < 12) return `In ${m} month${m === 1 ? "" : "s"}`;
  const y = Math.floor(m / 12);
  const rest = m % 12;
  return `In ${y} year${y === 1 ? "" : "s"}${rest ? `, ${rest} month${rest === 1 ? "" : "s"}` : ""}`;
}
