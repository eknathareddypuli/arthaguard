/** Shares: sector mix and concentration. Prices are the visitor's own; nothing is fetched. */
import type { HoldingValuation, Holding, OtherHolding, Sector } from "./types";

export const SHARE_LIMITS = { companyPct: 10, sectorPct: 30, priceOldDays: 7 } as const;
export type Share = OtherHolding & { quantity: number };

/** One company, or an ETF, entered with a quantity. */
export const isShare = (h: Holding): h is Share => h.bucket === "other" && h.kind === "Shares and equity ETFs" && !!h.quantity;
export const isCompany = (h: Holding): h is Share => isShare(h) && h.sector !== "ETF or index fund";
export const nameKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ").replace(/ (ltd|limited)\.?$/, "");

/** Share of the whole portfolio in this company, over every lot of it. */
export function companyPct(h: Share, holdings: readonly Holding[], values: readonly HoldingValuation[]): number {
  const ids = new Set(holdings.filter((o) => isCompany(o) && nameKey(o.name) === nameKey(h.name)).map((o) => o.id));
  return values.filter((v) => ids.has(v.id)).reduce((s, v) => s + v.weightPct, 0);
}

export interface SectorRow { sector: Sector; value: number; pct: number; count: number }
/** ETFs spread over many companies, so they are listed but never flagged. */
export function sectorMix(holdings: readonly Holding[], values: readonly HoldingValuation[]): { rows: SectorRow[]; total: number } {
  const byId = new Map(values.map((v) => [v.id, v.value]));
  const rows = new Map<Sector, SectorRow>();
  let total = 0;
  for (const h of holdings.filter(isShare)) {
    const value = byId.get(h.id) ?? 0;
    const sector = h.sector ?? "Not set";
    const r = rows.get(sector) ?? { sector, value: 0, pct: 0, count: 0 };
    rows.set(sector, { ...r, value: r.value + value, count: r.count + 1 });
    total += value;
  }
  return { total, rows: [...rows.values()].map((r) => ({ ...r, pct: total > 0 ? (r.value / total) * 100 : 0 })).sort((a, b) => b.value - a.value) };
}
export const sectorFlagged = (r: SectorRow) => r.sector !== "ETF or index fund" && r.sector !== "Not set" && r.pct > SHARE_LIMITS.sectorPct;
