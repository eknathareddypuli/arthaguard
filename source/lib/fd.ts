import { effectiveTaxPct } from "./mathEngine";

/** A fixed deposit with quarterly compounding. Tax at slab plus cess on all interest. */
export function fdAfterTax(o: { amount: number; ratePct: number; years: number; slabPct: number; inflationPct: number }) {
  const interest = o.amount * (1 + o.ratePct / 400) ** (4 * o.years) - o.amount;
  const tax = (interest * effectiveTaxPct(o.slabPct, true)) / 100;
  const kept = o.amount + interest - tax;
  const todayMoney = kept / (1 + o.inflationPct / 100) ** o.years;
  const yearly = (end: number) => ((end / o.amount) ** (1 / o.years) - 1) * 100;
  return { interest, tax, kept, todayMoney, postTaxPct: yearly(kept), realPct: yearly(todayMoney) };
}
