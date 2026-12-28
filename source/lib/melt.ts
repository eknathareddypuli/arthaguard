/** The home page example: one year of a return, after tax and rising prices. The visitor picks the rate, so nothing is forecast. */
import { realReturnPct } from "./mathEngine";
import { TAX_RULES } from "./taxRules";

export const EXAMPLE = { slabPct: 30, inflationPct: 6 } as const;
export type MeltId = "fd" | "fund" | "policy" | "gold" | "crypto";
export interface MeltKind { id: MeltId; tab: string; says: string; rate: number; tax(gain: number): number; taxShort: string; taxNote: string; caution: string }

const e = TAX_RULES.equity;
export const MELT_KINDS: readonly MeltKind[] = [
  { id: "fd", tab: "Bank FD", says: "Your FD says", rate: 7, tax: (g) => (g * EXAMPLE.slabPct) / 100, taxShort: "30% slab", taxNote: "Interest is taxed at your slab every year, even if you do not take it out.", caution: "Only ₹5 lakh per bank is insured, interest included." },
  { id: "fund", tab: "Equity fund", says: "Your fund shows", rate: 12, tax: (g) => (Math.max(0, g - e.annualExemptionInr) * e.longTermPct) / 100, taxShort: "12.5% over ₹1.25L", taxNote: "Held over a year: 12.5% on gains above ₹1.25 lakh.", caution: "It can also fall, and by a third or more in a bad year." },
  { id: "policy", tab: "LIC policy", says: "Your policy pays", rate: 5.5, tax: () => 0, taxShort: "usually tax-free", taxNote: "Usually tax-free, within the premium limits.", caution: "Ending a policy early often returns less than you paid." },
  { id: "gold", tab: "Gold", says: "Your gold gained", rate: 10, tax: (g) => (g * EXAMPLE.slabPct) / 100, taxShort: "30% slab", taxNote: "Sold within 2 years: taxed at your slab.", caution: "Making charges are usually lost when you sell jewellery." },
  { id: "crypto", tab: "Crypto", says: "Your crypto gained", rate: 20, tax: (g) => (g * TAX_RULES.crypto.gainsPct) / 100, taxShort: "flat 30%", taxNote: "A flat 30%, whatever your slab.", caution: "Unregulated in India. A loss cannot reduce any other tax." },
];

export interface Melted { earned: number; tax: number; prices: number; left: number; says: number; afterTax: number; real: number }

export function melt(kind: MeltKind, amount: number, ratePct: number): Melted {
  const earned = (amount * ratePct) / 100;
  const tax = kind.tax(earned);
  const afterTax = ratePct - (tax / amount) * 100;
  const real = realReturnPct(afterTax, EXAMPLE.inflationPct);
  const left = (amount * real) / 100;
  return { earned, tax, prices: earned - tax - left, left, says: ratePct, afterTax, real };
}
