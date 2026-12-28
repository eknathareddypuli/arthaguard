/** Old or new regime for tax year 2026-27. Income taxed at special rates (share gains, crypto) is left out of both sides. */
import { TAX_RULES } from "./taxRules";

export const REGIME = {
  new: { slabs: [[400_000, 0], [800_000, 5], [1_200_000, 10], [1_600_000, 15], [2_000_000, 20], [2_400_000, 25], [Infinity, 30]], standard: 75_000, rebateUpTo: 1_200_000, rebate: 60_000 },
  old: { standard: 50_000, rebateUpTo: 500_000, rebate: 12_500, limits: { c80: 150_000, nps: 50_000, homeInterest: 200_000 } },
} as const;
export type Age = "under60" | "60to79" | "80up";
const oldSlabs = (age: Age): readonly (readonly [number, number])[] => {
  const free = age === "80up" ? 500_000 : age === "60to79" ? 300_000 : 250_000;
  return [[free, 0], ...(free < 500_000 ? [[500_000, 5] as const] : []), [1_000_000, 20], [Infinity, 30]];
};
export function slabTax(income: number, slabs: readonly (readonly [number, number])[]): number {
  let [tax, from] = [0, 0];
  for (const [to, pct] of slabs) { if (income > from) tax += ((Math.min(income, to) - from) * pct) / 100; from = to; }
  return tax;
}
const SURCHARGE = { new: [[5e6, 10], [1e7, 15], [2e7, 25]], old: [[5e6, 10], [1e7, 15], [2e7, 25], [5e7, 37]] } as const;

function withExtras(income: number, regime: "new" | "old", age: Age) {
  const slabs = regime === "new" ? REGIME.new.slabs : oldSlabs(age);
  const r = REGIME[regime];
  let tax = slabTax(income, slabs);
  if (income <= r.rebateUpTo) tax = Math.max(0, tax - r.rebate);
  // Just above ₹12 lakh, the new regime never takes more than the income above it.
  else if (regime === "new") tax = Math.min(tax, income - r.rebateUpTo);
  const steps = SURCHARGE[regime];
  const at = steps.findLastIndex(([from]) => income > from);
  let surcharge = 0;
  if (at >= 0) {
    const [from, pct] = steps[at];
    const before = at ? steps[at - 1][1] : 0;
    // Marginal relief: crossing a line cannot cost more than the income above it.
    const most = slabTax(from, slabs) * (1 + before / 100) + (income - from);
    surcharge = Math.max(0, Math.min(tax * (1 + pct / 100), most) - tax);
  }
  const cess = ((tax + surcharge) * TAX_RULES.cessPct) / 100;
  return { tax, surcharge, cess, total: tax + surcharge + cess };
}

export interface RegimeInput { salary: number; other: number; age: Age; hra: number; c80: number; health: number; homeInterest: number; nps: number; more: number; employerNps: number }
export interface RegimeSide { taken: number; taxable: number; tax: number; surcharge: number; cess: number; total: number }
export function regimes(i: RegimeInput): { old: RegimeSide; new: RegimeSide; gap: number; needed: number | null; claimed: number } {
  const std = (n: number) => Math.min(n, i.salary);
  const L = REGIME.old.limits;
  const gross = i.salary + i.other;
  const claimed = Math.min(i.hra, i.salary) + Math.min(i.c80, L.c80) + i.health + Math.min(i.homeInterest, L.homeInterest) + Math.min(i.nps, L.nps) + i.more;
  const side = (regime: "new" | "old", off: number): RegimeSide => { const taken = Math.min(gross, std(REGIME[regime].standard) + i.employerNps + off); const taxable = gross - taken; return { taken, taxable, ...withExtras(taxable, regime, i.age) }; };
  const [o, n] = [side("old", claimed), side("new", 0)];
  // The deductions at which the old regime would first match the new one.
  let needed: number | null = null;
  if (n.total < 1) needed = null;
  else if (side("old", gross).total <= n.total) {
    let [lo, hi] = [0, gross];
    for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (side("old", mid).total <= n.total) hi = mid; else lo = mid; }
    needed = hi;
  }
  return { old: o, new: n, gap: o.total - n.total, needed, claimed };
}
