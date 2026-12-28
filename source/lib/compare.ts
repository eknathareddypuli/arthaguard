/** Side-by-side maths: leaving a holding for something else, and the same money in other places. */
import { addMonths, monthsBetween, yearsBetween } from "./dates";
import { effectiveTaxPct, fundLots, otherTaxPct, policyReturns, realReturnPct, sameOwner, settingsFor } from "./mathEngine";
import { TAX_RULES } from "./taxRules";
import type { Holding, HoldingValuation, InsuranceHolding, IsoDate, Settings } from "./types";

export interface ExitFacts {
  /** Tax that leaving today would trigger. */
  tax: number;
  /** A starting estimate the visitor can change. */
  costPct: number;
  /** Set when the holding normally cannot be closed yet. */
  blocked: string | null;
  note: string;
  /** Known after-tax return if kept. null when only the visitor can assume one. */
  stayPct: number | null;
}

export function exitFacts(h: Holding, v: HoldingValuation, all: readonly Holding[], settings: Settings, today: IsoDate): ExitFacts {
  const s = settingsFor(settings, h);
  const base = { tax: v.taxIfRealised, costPct: 0, blocked: null, note: "", stayPct: null };
  if (h.bucket === "bank") {
    const held = yearsBetween(h.startDate, today);
    const matured = h.maturityDate !== null && h.maturityDate <= today;
    const taxed = { ...base, tax: 0, stayPct: matured ? 0 : v.postTaxPct, note: "Interest is taxed every year anyway, so leaving adds no extra tax." };
    if (matured || h.schemeType === "Savings") return taxed;
    switch (h.schemeType) {
      case "FD": case "RD":
        return { ...taxed, costPct: Math.round(Math.min(held, 5) * 10) / 10, note: `${taxed.note} The cost shown assumes a penalty of 1 point off the rate for the time held.` };
      case "SGB": {
        const longTerm = monthsBetween(h.startDate, today) > TAX_RULES.sgb.longTermMonths;
        const pct = effectiveTaxPct(longTerm ? TAX_RULES.sgb.longTermPct : h.taxSlabPct ?? s.taxSlabPct, s.includeCess);
        return { ...base, tax: (Math.max(0, v.value - v.invested) * pct) / 100, note: "Selling before maturity gives up the tax exemption that original subscribers get." };
      }
      case "PPF": return { ...taxed, blocked: "PPF can be closed early only after 5 years, and only for reasons such as illness or education.", note: "Interest is tax-free." };
      case "SSY": return { ...taxed, blocked: "Sukanya Samriddhi stays locked until she is 18, apart from hardship cases.", note: "Interest is tax-free." };
      case "NSC": return { ...taxed, blocked: "NSC normally cannot be closed before its 5 years are over." };
      case "RBI Bond": return { ...taxed, blocked: "RBI bonds can be closed early only by people aged 60 or above." };
      case "KVP": return { ...taxed, blocked: held < 2.5 ? "KVP cannot normally be closed before 2 years and 6 months." : null };
      default: return { ...taxed, costPct: h.schemeType === "SCSS" ? (held < 2 ? 1.5 : 1) : h.schemeType === "MIS" ? (held < 3 ? 2 : 1) : 1, blocked: held < 0.5 && h.schemeType !== "SCSS" ? "This scheme cannot be closed in its first months." : null };
    }
  }
  if (h.bucket === "mutualFund") {
    // A SIP pays the load only on instalments from the last year.
    const recent = h.category === "Debt" ? 0 : fundLots(h, v.value, today).filter((l) => monthsBetween(l.date, today) < TAX_RULES.equity.typicalExitLoadMonths).reduce((t, l) => t + l.value, 0);
    const early = recent > 0 && v.value > 0;
    return { ...base, costPct: early ? Math.round((recent / v.value) * 100) / 100 : 0, note: early ? "Many equity funds charge about 1% in the first year. The scheme document has the exact figure." : "Some of this tax would be due later in any case." };
  }
  if (h.bucket === "crypto") return { ...base, note: "Exchanges also withhold 1% TDS, which can be claimed back in the tax return." };
  if (h.bucket === "insurance") {
    const policies = sameOwner(all, h).filter((x): x is InsuranceHolding => x.bucket === "insurance");
    return { ...base, stayPct: policyReturns(h, policies, s, today).fromHerePct, note: "The surrender value already includes the insurer's deduction. Leaving also ends the life cover, and any future premiums would be freed up." };
  }
  if (h.kind === "EPF") return { ...base, tax: 0, stayPct: h.ratePct, blocked: "EPF can be closed only after leaving work or at retirement." };
  if (h.kind === "NPS") return { ...base, tax: 0, blocked: "Leaving NPS early means using 80% of the balance to buy a pension." };
  return { ...base, note: h.kind === "Gold" ? "Jewellers usually deduct making charges and a margin. Add that to the exit cost." : "Some of this tax would be due later in any case." };
}

export interface SwitchResult { taxInr: number; costInr: number; left: number; breakEvenYears: number | null; stayValue: number; moveValue: number }

/** Rates are after tax and are assumptions, not forecasts. */
export function compareSwitch(i: { value: number; tax: number; costPct: number; stayPct: number; movePct: number; years: number }): SwitchResult {
  const costInr = (i.value * i.costPct) / 100;
  const left = Math.max(0, i.value - i.tax - costInr);
  const stay = 1 + i.stayPct / 100;
  const move = 1 + i.movePct / 100;
  const breakEvenYears = left >= i.value ? (move > stay ? 0 : null) : left > 0 && move > stay ? Math.log(i.value / left) / Math.log(move / stay) : null;
  return { taxInr: i.tax, costInr, left, breakEvenYears, stayValue: i.value * stay ** i.years, moveValue: left * move ** i.years };
}

export type PastTax = "slab" | "free" | "equity" | "debt" | "crypto" | "gold";
export interface PastRow { value: number; afterTax: number; realValue: number; yearlyPct: number }

/** What an amount became over a past period. `ratio` is the end price divided by the start price. */
export function pastFromPrices(amount: number, ratio: number, tax: PastTax, from: IsoDate, today: IsoDate, s: Settings): PastRow {
  const value = amount * ratio;
  const gain = Math.max(0, value - amount);
  const long = (m: number) => addMonths(from, m) < today;
  const e = TAX_RULES.equity;
  const rate = tax === "free" ? 0 : tax === "crypto" ? TAX_RULES.crypto.gainsPct
    : tax === "equity" ? (long(e.longTermMonths) ? e.longTermPct * (gain > 0 ? Math.max(0, gain - e.annualExemptionInr) / gain : 0) : e.shortTermPct)
      : tax === "debt" ? (from < TAX_RULES.debtFundSlabFrom && long(24) ? TAX_RULES.nonEquity.longTermPct : s.taxSlabPct)
        : tax === "gold" ? otherTaxPct({ id: "", bucket: "other", kind: "Gold ETF or fund", name: "", invested: 1, currentValue: 1, ratePct: null, purchaseDate: from }, { ...s, includeCess: false }, today, 1)
          : s.taxSlabPct;
  return finish(amount, value, value - (gain * effectiveTaxPct(rate, s.includeCess)) / 100, yearsBetween(from, today), s);
}

/** Fixed-rate schemes, with interest taxed every year and compounded once a year. */
export function pastFromRate(amount: number, ratePct: number, taxFree: boolean, from: IsoDate, today: IsoDate, s: Settings): PastRow {
  const y = yearsBetween(from, today);
  const post = taxFree ? ratePct : ratePct * (1 - effectiveTaxPct(s.taxSlabPct, s.includeCess) / 100);
  return finish(amount, amount * (1 + ratePct / 100) ** y, amount * (1 + post / 100) ** y, y, s);
}

function finish(amount: number, value: number, afterTax: number, years: number, s: Settings): PastRow {
  const growth = amount > 0 ? afterTax / amount : 1;
  return {
    value, afterTax,
    realValue: afterTax / (1 + s.inflationPct / 100) ** years,
    yearlyPct: years >= 1 ? realReturnPct((Math.max(0, growth) ** (1 / years) - 1) * 100, 0) : (growth - 1) * 100,
  };
}
