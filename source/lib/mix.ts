/** The split across shares, debt, gold and crypto, against one the visitor chose. It never says what the split should be. */
import { FUND_SHARES } from "./stories";
import { MIX_CLASSES, type Holding, type HoldingValuation, type MixClass } from "./types";

export const MIX_NAMES: Record<MixClass, string> = { shares: "Shares and equity funds", debt: "Deposits and debt", gold: "Gold", crypto: "Crypto" };
/** Drift worth pointing out, in percentage points. */
export const DRIFT_POINTS = 5;

/** Share of a holding in company shares, gold or crypto. The rest is debt. */
function parts(h: Holding): Partial<Record<MixClass, number>> {
  const equity = (n: number) => ({ shares: n, debt: 1 - n });
  switch (h.bucket) {
    case "crypto": return { crypto: 1 };
    case "mutualFund": return equity(FUND_SHARES[h.category]);
    case "insurance": return equity(h.policyType === "ULIP" ? 0.7 : 0);
    case "bank": return h.schemeType === "SGB" ? { gold: 1 } : { debt: 1 };
    case "other": return h.kind === "Shares and equity ETFs" ? equity(1) : h.kind === "NPS" ? equity(0.5) : h.kind === "EPF" ? { debt: 1 } : { gold: 1 };
  }
}
export function mixNow(holdings: readonly Holding[], values: readonly HoldingValuation[]) {
  const by = { shares: 0, debt: 0, gold: 0, crypto: 0 };
  for (const h of holdings) { const v = values.find((x) => x.id === h.id)?.value ?? 0; for (const [c, n] of Object.entries(parts(h)) as [MixClass, number][]) by[c] += v * n; }
  const total = MIX_CLASSES.reduce((s, c) => s + by[c], 0);
  return { by, total, pct: Object.fromEntries(MIX_CLASSES.map((c) => [c, total > 0 ? (by[c] / total) * 100 : 0])) as Record<MixClass, number>, guessed: holdings.some((h) => (h.bucket === "mutualFund" && /Hybrid/.test(h.category)) || (h.bucket === "insurance" && h.policyType === "ULIP") || (h.bucket === "other" && h.kind === "NPS")) };
}
export function drift(now: ReturnType<typeof mixNow>, target: Record<MixClass, number>) {
  const rows = MIX_CLASSES.map((c) => ({ id: c, now: now.pct[c], target: target[c], points: now.pct[c] - target[c], amount: now.by[c] - (now.total * target[c]) / 100, value: now.by[c] })).filter((r) => r.now > 0.05 || r.target > 0);
  // Fresh money that would bring every part back to its target with nothing sold. Impossible if a part held has a target of 0.
  const need = rows.some((r) => r.target === 0 && r.value > 0.5) ? null : Math.max(0, ...rows.filter((r) => r.target > 0).map((r) => (r.value * 100) / r.target)) - now.total;
  return { rows, off: rows.filter((r) => Math.abs(r.points) >= DRIFT_POINTS), fresh: need === null ? null : Math.max(0, need) };
}
