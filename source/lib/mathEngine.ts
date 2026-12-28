/**
 * Deterministic maths engine. Pure functions: no I/O and no clock reads.
 * "Today" and prices are always passed in, so every result is reproducible.
 */
import { exemptionUsed } from "./sales";
import { addMonths, daysBetween, minDate, monthsBetween, yearsBetween } from "./dates";
import { NEAR_MATURITY_DAYS, RISK_THRESHOLDS, TAX_RULES } from "./taxRules";
import type {
  BankHolding,
  BucketId,
  BucketSummary,
  CryptoHolding,
  BankSchemeType,
  Holding,
  HoldingValuation,
  InsuranceHolding,
  IsoDate,
  LiquidityCode,
  MfCategory,
  MutualFundHolding,
  OtherHolding,
  Owner,
  Portfolio,
  PortfolioAnalysis,
  PortfolioMetrics,
  PriceBook,
  PriceQuote,
  RiskFlag,
  RiskRating,
  Settings,
} from "./types";

/* ---------- primitives ---------- */

/** Real return by the Fisher relation: 4.9% nominal with 6% inflation is -1.04%. */
export const realReturnPct = (nominalPct: number, inflationPct: number) =>
  ((1 + nominalPct / 100) / (1 + inflationPct / 100) - 1) * 100;

export const effectiveTaxPct = (ratePct: number, includeCess: boolean) =>
  includeCess ? ratePct * (1 + TAX_RULES.cessPct / 100) : ratePct;

/** 7% at a 30% slab = 4.9%. */
export const postTaxYieldPct = (yieldPct: number, taxPct: number) => yieldPct * (1 - taxPct / 100);

export const compound = (principal: number, ratePct: number, years: number, perYear: number) =>
  principal * Math.pow(1 + ratePct / 100 / perYear, perYear * years);

/** CAGR from 12 months; below that the plain return, since annualising a few weeks misleads. */
export function periodReturn(invested: number, value: number, from: IsoDate, today: IsoDate) {
  if (invested <= 0) return { pct: 0, annualised: false };
  const ratio = Math.max(0, value) / invested;
  if (monthsBetween(from, today) < 12) return { pct: (ratio - 1) * 100, annualised: false };
  return { pct: (Math.pow(ratio, 1 / yearsBetween(from, today)) - 1) * 100, annualised: true };
}

export interface CashFlow { years: number; amount: number }

/** Yearly return that makes a set of cash flows balance, in %. null when they never can. */
export function irrPct(flows: readonly CashFlow[]): number | null {
  if (!flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) return null;
  const npv = (r: number) => flows.reduce((s, f) => s + f.amount / Math.pow(1 + r, f.years), 0);
  let lo = -0.99;
  let hi = 10;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (npv(lo) * npv(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return ((lo + hi) / 2) * 100;
}

/* ---------- family ---------- */

export const ownerOf = (h: { owner?: Owner }): Owner => h.owner ?? "Self";
/** The same settings, with that person's own tax slab. */
export const settingsFor = (s: Settings, h: { owner?: Owner }): Settings => {
  const slab = s.slabs?.[ownerOf(h)];
  return slab === undefined || ownerOf(h) === "Self" ? s : { ...s, taxSlabPct: slab };
};
export const sameOwner = <T extends { owner?: Owner }>(xs: readonly T[], h: { owner?: Owner }) => xs.filter((x) => ownerOf(x) === ownerOf(h));

/* ---------- bank and government schemes ---------- */

/** Interest is paid out, so the balance stays at the amount invested. */
export const PAYOUT_SCHEMES: ReadonlySet<BankSchemeType> = new Set(["SCSS", "MIS", "Post Office TD", "RBI Bond"]);
const DICGC_SCHEMES: ReadonlySet<BankSchemeType> = new Set(["Savings", "FD", "RD"]);
const TAX_FREE_SCHEMES: ReadonlySet<BankSchemeType> = new Set(["PPF", "SSY"]);
const YEARLY_COMPOUNDING: ReadonlySet<BankSchemeType> = new Set(["PPF", "SSY", "NSC", "KVP"]);

const SCHEME_NOTE: Partial<Record<BankSchemeType, string>> = {
  PPF: "15-year term; partial withdrawal is allowed only from the 7th year.",
  SSY: "Runs 21 years from opening; part can be withdrawn for education once she is 18.",
  SCSS: "Closing early costs up to 1.5% of the deposit.",
  MIS: "Can be closed after 1 year, with 1% to 2% deducted.",
  NSC: "Cannot normally be closed before 5 years.",
  KVP: "Can be closed after 2 years and 6 months.",
  "Post Office TD": "Can be closed after 6 months, at a lower rate.",
  "RBI Bond": "Early exit is open only to senior citizens. The rate resets every six months.",
};

export function bankAccrual(h: BankHolding, today: IsoDate): { invested: number; value: number } {
  const end = h.maturityDate ? minDate(today, h.maturityDate) : today;
  switch (h.schemeType) {
    case "SGB":
      return { invested: h.principal, value: h.currentValue ?? h.principal };
    case "RD": {
      let invested = 0;
      let value = 0;
      for (let i = 0; i < 600; i++) {
        const paidOn = addMonths(h.startDate, i);
        if (paidOn > today || (h.maturityDate && paidOn >= h.maturityDate)) break;
        invested += h.principal;
        value += compound(h.principal, h.ratePct, yearsBetween(paidOn, end), 4);
      }
      return { invested, value };
    }
    default:
      if (PAYOUT_SCHEMES.has(h.schemeType)) return { invested: h.principal, value: h.principal };
      return {
        invested: h.principal,
        value: compound(h.principal, h.ratePct, yearsBetween(h.startDate, end), YEARLY_COMPOUNDING.has(h.schemeType) ? 1 : 4),
      };
  }
}

function valueBank(h: BankHolding, settings: Settings, today: IsoDate): Draft {
  const { invested, value } = bankAccrual(h, today);
  const slab = effectiveTaxPct(h.taxSlabPct ?? settings.taxSlabPct, settings.includeCess);
  const gain = value - invested;
  const matured = h.maturityDate !== null && h.maturityDate <= today;
  const base = {
    id: h.id,
    bucket: "bank" as const,
    label: h.bankName,
    subType: h.schemeType,
    invested,
    value,
    annualised: true,
    valuedBy: "accrued" as const,
    risk: "Low" as RiskRating,
  };
  const locked = {
    liquidity: (matured ? "instant" : "locked") as LiquidityCode,
    liquidityLabel: matured ? "Matured, payable now" : "Locked till maturity",
  };

  if (TAX_FREE_SCHEMES.has(h.schemeType)) {
    return {
      ...base, ...locked,
      preTaxPct: h.ratePct,
      postTaxPct: h.ratePct,
      taxIfRealised: 0,
      protection: "Government of India backed",
      notes: ["Interest is tax-free.", SCHEME_NOTE[h.schemeType] ?? ""],
    };
  }

  if (h.schemeType === "SGB") {
    const months = monthsBetween(h.startDate, today);
    const price = periodReturn(invested, value, h.startDate, today);
    const longTerm = months > TAX_RULES.sgb.longTermMonths;
    const gainTaxPct = h.originalSubscriber
      ? 0
      : longTerm ? effectiveTaxPct(TAX_RULES.sgb.longTermPct, settings.includeCess) : slab;
    const tax = (Math.max(0, gain) * gainTaxPct) / 100;
    const afterTax = periodReturn(invested, value - tax, h.startDate, today);
    return {
      ...base, ...locked,
      annualised: price.annualised,
      valuedBy: "entered",
      risk: "Moderate",
      preTaxPct: price.pct + h.ratePct,
      postTaxPct: afterTax.pct + postTaxYieldPct(h.ratePct, slab),
      taxIfRealised: tax,
      protection: "Government of India backed",
      notes: [
        h.originalSubscriber
          ? "Shown as held to maturity: gains are exempt only for original subscribers who hold to maturity. Exiting earlier is taxable."
          : "Bought on the exchange: gains are taxable even at maturity since 1 April 2026.",
        "The interest is taxed at slab. The value moves with the gold price.",
      ],
    };
  }

  const notes = ["Interest is added to income and taxed at slab every year."];
  if (matured) notes.unshift("This deposit has matured, so it has stopped earning the contracted rate.");
  else if (h.schemeType !== "Savings") notes.push(SCHEME_NOTE[h.schemeType] ?? "Breaking it early usually costs a penalty on the rate.");
  if (PAYOUT_SCHEMES.has(h.schemeType)) notes.push("Interest is paid out to you, so it is not added to the value here.");
  return {
    ...base,
    ...(h.schemeType === "Savings"
      ? { liquidity: "instant" as const, liquidityLabel: "Instant" }
      : locked),
    preTaxPct: h.ratePct,
    postTaxPct: postTaxYieldPct(h.ratePct, slab),
    taxIfRealised: (Math.max(0, gain) * slab) / 100,
    protection: DICGC_SCHEMES.has(h.schemeType) ? "DICGC insured to ₹5L per bank" : "Government of India backed",
    notes,
  };
}

/* ---------- mutual funds ---------- */

const EQUITY_TAXED: ReadonlySet<MfCategory> = new Set([
  "Large Cap", "Flexi Cap", "Mid Cap", "Small Cap", "Equity Hybrid",
]);
export const isEquityTaxed = (c: MfCategory) => EQUITY_TAXED.has(c);

const FUND_RISK: Record<MfCategory, RiskRating> = {
  "Large Cap": "High",
  "Flexi Cap": "High",
  "Mid Cap": "Very High",
  "Small Cap": "Very High",
  "Equity Hybrid": "High",
  "Other Hybrid": "Moderate",
  Debt: "Moderate",
};

export type FundTaxClass = "equityShort" | "equityLong" | "slab" | "nonEquityLong";

export function fundTaxClass(category: MfCategory, purchaseDate: IsoDate, today: IsoDate): FundTaxClass {
  const months = monthsBetween(purchaseDate, today);
  // "Long term" means MORE than n months, so the day the nth month completes is still short term.
  const heldOver = (n: number) => months >= n && addMonths(purchaseDate, n) < today;
  if (isEquityTaxed(category)) return heldOver(TAX_RULES.equity.longTermMonths) ? "equityLong" : "equityShort";
  if (category === "Debt" && purchaseDate >= TAX_RULES.debtFundSlabFrom) return "slab";
  return heldOver(TAX_RULES.nonEquity.longTermMonths) ? "nonEquityLong" : "slab";
}

/** Instalment dates already counted in the invested amount. */
export function instalments(h: Pick<MutualFundHolding, "purchaseDate" | "sip">, today: IsoDate): IsoDate[] {
  if (!h.sip) return [h.purchaseDate];
  const end = minDate(today, minDate(h.sip.countedTo, h.sip.endDate ?? h.sip.countedTo));
  const out: IsoDate[] = [];
  for (let i = 0; i < 720; i++) { const d = addMonths(h.purchaseDate, i); if (d > end) break; out.push(d); }
  return out;
}
/** Instalments that have probably gone out since the holding was last updated. */
export function instalmentsSince(h: MutualFundHolding, today: IsoDate): number {
  if (!h.sip) return 0;
  const { countedTo } = h.sip;
  return instalments({ purchaseDate: h.purchaseDate, sip: { ...h.sip, countedTo: today } }, today).filter((d) => d > countedTo).length;
}

export interface Lot { date: IsoDate; invested: number; value: number }

/**
 * One lot per purchase date. For a SIP, today's value is shared out as if every instalment grew at the same
 * yearly rate, so the total is exact and the split between short and long term is an estimate. Units worked out
 * from past NAVs make the split exact.
 */
export function fundLots(h: MutualFundHolding, value: number, today: IsoDate): Lot[] {
  if (h.lots?.length) {
    const units = sum(h.lots, (l) => l.units);
    return h.lots.map((l) => ({ date: l.date, invested: l.cost, value: (value * l.units) / units }));
  }
  const dates = instalments(h, today);
  if (!h.sip || dates.length === 0) return [{ date: h.purchaseDate, invested: h.invested, value }];
  const each = h.invested / dates.length;
  const known = h.sip.lots;
  if (known && known.length === dates.length) {
    const units = sum(known, (u) => u);
    return dates.map((date, i) => ({ date, invested: each, value: (value * known[i]) / units }));
  }
  const rate = sipReturnPct(dates, each, value, today);
  const grown = dates.map((d) => (rate === null ? 1 : Math.pow(1 + rate / 100, yearsBetween(d, today))));
  const total = sum(grown, (g) => g);
  return dates.map((date, i) => ({ date, invested: each, value: total > 0 ? (value * grown[i]) / total : value / dates.length }));
}

/** Yearly return on purchases of any size and date (XIRR). */
export function lotsReturnPct(lots: readonly Pick<Lot, "date" | "invested">[], value: number, today: IsoDate): number | null {
  const first = lots.reduce((d, l) => minDate(d, l.date), today);
  return irrPct([...lots.map((l) => ({ years: yearsBetween(first, l.date), amount: -l.invested })), { years: yearsBetween(first, today), amount: value }]);
}

/** Yearly return on dated instalments (XIRR). */
export function sipReturnPct(dates: readonly IsoDate[], each: number, value: number, today: IsoDate): number | null {
  const first = dates[0];
  return irrPct([...dates.map((d) => ({ years: yearsBetween(first, d), amount: -each })), { years: yearsBetween(first, today), amount: value }]);
}

/** Tax if the whole fund were sold today, worked out lot by lot. */
export function fundTax(h: MutualFundHolding, value: number, settings: Settings, today: IsoDate, ltcgTaxableShare: number): number {
  const rates = {
    equityShort: TAX_RULES.equity.shortTermPct,
    equityLong: TAX_RULES.equity.longTermPct * ltcgTaxableShare,
    slab: settings.taxSlabPct,
    nonEquityLong: TAX_RULES.nonEquity.longTermPct,
  };
  const gains = { equityShort: 0, equityLong: 0, slab: 0, nonEquityLong: 0 };
  for (const l of fundLots(h, value, today)) gains[fundTaxClass(h.category, l.date, today)] += l.value - l.invested;
  return sum(Object.keys(gains) as FundTaxClass[], (k) => (Math.max(0, gains[k]) * effectiveTaxPct(rates[k], settings.includeCess)) / 100);
}

export function fundValue(h: MutualFundHolding, prices: PriceBook) {
  const quote = h.amfiCode ? prices.nav[h.amfiCode] : undefined;
  if (h.units && quote?.price) return { value: h.units * quote.price, valuedBy: quote.source };
  return { value: h.currentValue, valuedBy: "entered" as const };
}

function valueFund(
  h: MutualFundHolding, settings: Settings, today: IsoDate, prices: PriceBook, ltcgTaxableShare: number,
): Draft {
  const { value, valuedBy } = fundValue(h, prices);
  const taxClass = fundTaxClass(h.category, h.purchaseDate, today);
  const tax = fundTax(h, value, settings, today, ltcgTaxableShare);
  const lots = fundLots(h, value, today);
  const grow = (end: number) => {
    const plain = periodReturn(h.invested, end, h.purchaseDate, today);
    if (lots.length < 2 || !plain.annualised) return plain;
    return { pct: lotsReturnPct(lots, end, today) ?? -100, annualised: true };
  };
  const pre = grow(value);
  const post = grow(value - tax);

  const notes: string[] = [];
  const equity = isEquityTaxed(h.category);
  if (h.sip || lots.length > 1) {
    const long = lots.filter((l) => ["equityLong", "nonEquityLong"].includes(fundTaxClass(h.category, l.date, today))).length;
    notes.push(`${lots.length} ${h.sip ? "instalment" : "purchase"}${lots.length === 1 ? "" : "s"} counted, each taxed on its own date. ${long} ${long === 1 ? "is" : "are"} long-term so far.`);
    if (h.sip && h.sip.lots?.length !== lots.length) notes.push("The split between instalments assumes steady growth, so the tax is an estimate.");
  } else if (taxClass === "equityShort") {
    const left = Math.max(1, TAX_RULES.equity.longTermMonths - monthsBetween(h.purchaseDate, today));
    notes.push(`Short-term window: gains taxed at 20%. Long-term treatment starts after about ${left} more month${left === 1 ? "" : "s"}.`);
    notes.push("Inside the first 12 months, when many equity funds charge an exit load. The scheme document has the exact terms.");
  } else if (taxClass === "equityLong") {
    notes.push("Long-term: 12.5% on equity gains above ₹1.25L a year, across all your equity.");
  } else if (taxClass === "nonEquityLong") {
    notes.push("Long-term (over 24 months): 12.5% without indexation.");
  } else if (h.category === "Debt" && h.purchaseDate >= TAX_RULES.debtFundSlabFrom) {
    notes.push("Bought on or after 1 April 2023: gains are taxed at slab whatever the holding period.");
  } else {
    notes.push("Held 24 months or less: gains are taxed at slab.");
  }

  return {
    id: h.id,
    bucket: "mutualFund",
    label: h.schemeName,
    subType: h.category,
    invested: h.invested,
    value,
    preTaxPct: pre.pct,
    postTaxPct: post.pct,
    annualised: pre.annualised,
    taxIfRealised: tax,
    liquidity: "t2",
    liquidityLabel: equity ? "T+2 to T+3" : "T+1 to T+2",
    protection: "SEBI regulated, not insured",
    risk: FUND_RISK[h.category],
    notes,
    valuedBy,
  };
}

/* ---------- crypto ---------- */

export const priceKey = (h: Pick<CryptoHolding, "symbol" | "coinId">) => h.coinId ?? h.symbol;

export function cryptoAmounts(h: CryptoHolding, prices: PriceBook) {
  const usdt = prices.crypto.USDT?.price ?? 0;
  const invested = h.quantity * h.buyPrice * (h.buyCurrency === "USDT" ? usdt : 1);
  const quote = prices.crypto[priceKey(h)];
  return quote?.price
    ? { invested, value: h.quantity * quote.price, valuedBy: quote.source }
    : { invested, value: invested, valuedBy: "unavailable" as const };
}

function valueCrypto(h: CryptoHolding, settings: Settings, today: IsoDate, prices: PriceBook): Draft {
  const { invested, value, valuedBy } = cryptoAmounts(h, prices);
  const gain = value - invested;
  const tax = (Math.max(0, gain) * effectiveTaxPct(TAX_RULES.crypto.gainsPct, settings.includeCess)) / 100;
  const pre = periodReturn(invested, value, h.purchaseDate, today);
  const post = periodReturn(invested, value - tax, h.purchaseDate, today);
  const notes = ["Gains taxed at a flat 30%. 1% TDS is withheld from the sale value and can be claimed in the return."];
  if (gain < 0) notes.push("This loss cannot be set off against any income, including gains on other tokens, or carried forward.");
  if (valuedBy === "unavailable") notes.unshift("No price found, so this is shown at cost.");
  if (h.venue === "Offshore exchange") notes.push("Offshore platforms may not deduct TDS, which leaves that step to the investor.");
  return {
    id: h.id,
    bucket: "crypto",
    label: h.symbol,
    subType: h.venue,
    invested,
    value,
    preTaxPct: pre.pct,
    postTaxPct: post.pct,
    annualised: pre.annualised,
    taxIfRealised: tax,
    liquidity: "instant",
    liquidityLabel: "Instant (24x7, at market price)",
    protection: "Unregulated, no insurance",
    risk: "Very High",
    notes,
    valuedBy,
  };
}

/* ---------- insurance ---------- */

export function premiumsPaid(h: InsuranceHolding, today: IsoDate): number {
  let n = 0;
  while (n < h.premiumYears && addMonths(h.startDate, n * 12) <= today) n++;
  return n;
}

/** Why the payout would be taxable, or null when it stays exempt. */
export function policyTaxReason(h: InsuranceHolding, all: readonly InsuranceHolding[]): string | null {
  const t = TAX_RULES.insurance;
  const cap = t.premiumToCover.find((c) => h.startDate >= c.from);
  if (cap && h.annualPremium > (h.sumAssured * cap.pct) / 100) return `the yearly premium is above ${cap.pct}% of the sum assured`;
  const ulip = h.policyType === "ULIP";
  const from = ulip ? t.ulipFrom : t.traditionalFrom;
  if (h.startDate < from) return null;
  const total = sum(all.filter((p) => p.policyType === h.policyType && p.startDate >= from), (p) => p.annualPremium);
  if (total <= (ulip ? t.ulipPremiumLimit : t.traditionalPremiumLimit)) return null;
  return ulip ? "ULIP premiums from February 2021 add up to more than ₹2.5L a year" : "premiums on policies from April 2023 add up to more than ₹5L a year";
}

export function policyReturns(h: InsuranceHolding, all: readonly InsuranceHolding[], settings: Settings, today: IsoDate) {
  const term = yearsBetween(h.startDate, h.maturityDate);
  const premiums = Array.from({ length: h.premiumYears }, (_, i) => ({ years: i, amount: -h.annualPremium }));
  const reason = policyTaxReason(h, all);
  const taxPct = reason === null ? 0
    : effectiveTaxPct(h.policyType === "ULIP" ? TAX_RULES.insurance.ulipGainPct : settings.taxSlabPct, settings.includeCess);
  const tax = (Math.max(0, h.maturityAmount - h.annualPremium * h.premiumYears) * taxPct) / 100;
  const paid = premiumsPaid(h, today);
  const left = Math.max(0, yearsBetween(today, h.maturityDate));
  const future = premiums.slice(paid).map((p) => ({ years: Math.max(0, yearsBetween(today, addMonths(h.startDate, p.years * 12))), amount: p.amount }));
  return {
    reason, tax, taxPct,
    wholePct: irrPct([...premiums, { years: term, amount: h.maturityAmount }]) ?? -100,
    wholePostTaxPct: irrPct([...premiums, { years: term, amount: h.maturityAmount - tax }]) ?? -100,
    /** Return on what is left to put in, counting today's surrender value as the starting amount. */
    fromHerePct: left > 0 && h.surrenderValue > 0
      ? irrPct([{ years: 0, amount: -h.surrenderValue }, ...future, { years: left, amount: h.maturityAmount - tax }])
      : null,
  };
}

function valueInsurance(h: InsuranceHolding, all: readonly InsuranceHolding[], settings: Settings, today: IsoDate): Draft {
  const r = policyReturns(h, all, settings, today);
  const invested = premiumsPaid(h, today) * h.annualPremium;
  const matured = h.maturityDate <= today;
  const notes = [
    r.reason === null ? "The payout looks tax-free under current rules." : `The payout looks taxable, because ${r.reason}.`,
    `If kept to maturity, the policy works out to ${r.wholePct.toFixed(1)}% a year on every premium paid.`,
  ];
  if (r.fromHerePct !== null) notes.push(`From today onwards, the remaining premiums and surrender value earn ${r.fromHerePct.toFixed(1)}% a year.`);
  notes.push("Part of the premium pays for life cover, which this return does not count.");
  return {
    id: h.id, bucket: "insurance", label: h.policyName, subType: h.policyType,
    invested, value: h.surrenderValue,
    preTaxPct: r.wholePct, postTaxPct: r.wholePostTaxPct, annualised: true,
    taxIfRealised: (Math.max(0, h.surrenderValue - invested) * r.taxPct) / 100,
    liquidity: matured ? "instant" : "locked",
    liquidityLabel: matured ? "Matured, payable now" : "Locked; surrender value only",
    protection: "IRDAI regulated insurer",
    risk: h.policyType === "ULIP" ? "High" : "Low",
    notes, valuedBy: "entered",
  };
}

/* ---------- retirement, gold and shares ---------- */

/** Grams x purity x gold price. null when the holding does not follow the live price. */
export function goldValue(h: Pick<OtherHolding, "kind" | "grams" | "purity">, prices: PriceBook): number | null {
  return h.kind === "Gold" && h.grams && prices.gold?.price ? h.grams * ((h.purity ?? 24) / 24) * prices.gold.price : null;
}

export function otherTaxPct(h: OtherHolding, settings: Settings, today: IsoDate, taxableShare: number): number {
  const over = (n: number) => addMonths(h.purchaseDate, n) < today;
  const t = TAX_RULES;
  const rate = {
    EPF: 0,
    NPS: 0,
    Gold: over(t.physicalGold.longTermMonths) ? t.physicalGold.longTermPct : settings.taxSlabPct,
    "Gold ETF or fund": over(t.goldFund.longTermMonths) ? t.goldFund.longTermPct : settings.taxSlabPct,
    "Shares and equity ETFs": over(t.equity.longTermMonths) ? t.equity.longTermPct * taxableShare : t.equity.shortTermPct,
  }[h.kind];
  return effectiveTaxPct(rate, settings.includeCess);
}

const OTHER_FACTS: Record<OtherHolding["kind"], Pick<Draft, "liquidity" | "liquidityLabel" | "protection" | "risk"> & { note: string }> = {
  EPF: { liquidity: "locked", liquidityLabel: "Locked till retirement, with limited withdrawals", protection: "Run by EPFO, a government body", risk: "Low", note: "Interest is tax-free on your own yearly contributions up to ₹2.5L." },
  NPS: { liquidity: "locked", liquidityLabel: "Locked for 15 years or till 60", protection: "PFRDA regulated, not insured", risk: "Moderate", note: "60% of the final amount is tax-free. The rest, whether taken as cash or pension, is taxed at slab and is not deducted here." },
  Gold: { liquidity: "t2", liquidityLabel: "Days, at the jeweller's price", protection: "None; purity and storage are your risk", risk: "Moderate", note: "Taxed at slab up to 24 months, then 12.5%. Making charges are usually lost on sale." },
  "Gold ETF or fund": { liquidity: "t2", liquidityLabel: "T+1 to T+3", protection: "SEBI regulated, not insured", risk: "Moderate", note: "Taxed at slab at first, then 12.5%. The 12-month line used here is for ETFs; gold funds need 24 months." },
  "Shares and equity ETFs": { liquidity: "t2", liquidityLabel: "T+1", protection: "SEBI regulated, not insured", risk: "Very High", note: "20% on gains up to 12 months, then 12.5% above the ₹1.25L yearly limit shared with equity funds." },
};

export const isLongTerm = (h: OtherHolding, today: IsoDate) => addMonths(h.purchaseDate, TAX_RULES.equity.longTermMonths) < today;

function valueOther(o: OtherHolding, settings: Settings, today: IsoDate, taxableShare: number, prices: PriceBook): Draft {
  const live = goldValue(o, prices);
  const h = live === null ? o : { ...o, currentValue: live };
  const { note, ...facts } = OTHER_FACTS[h.kind];
  const tax = (Math.max(0, h.currentValue - h.invested) * otherTaxPct(h, settings, today, taxableShare)) / 100;
  const pre = h.ratePct !== null ? { pct: h.ratePct, annualised: true } : periodReturn(h.invested, h.currentValue, h.purchaseDate, today);
  const post = h.ratePct !== null ? pre : periodReturn(h.invested, h.currentValue - tax, h.purchaseDate, today);
  return {
    id: h.id, bucket: "other", label: h.name, subType: h.kind, invested: h.invested, value: h.currentValue,
    preTaxPct: pre.pct, postTaxPct: post.pct, annualised: pre.annualised, taxIfRealised: tax,
    ...facts, notes: live === null ? [...(o.dateGuessed ? ["The buy date is a rough one, so the yearly return and tax are estimates."] : []), note] : [note, "Follows the international gold price. Indian shops charge more, because of duty and GST, and pay less when they take it back."],
    valuedBy: live === null ? "entered" : prices.gold!.source,
  };
}

/* ---------- portfolio ---------- */

type Draft = Omit<HoldingValuation, "weightPct" | "realPct" | "dayChangeInr">;

/** The published price a holding's value follows, if any. */
export function quoteFor(h: Holding, prices: PriceBook): PriceQuote | undefined {
  if (h.bucket === "mutualFund") return h.units && h.amfiCode ? prices.nav[h.amfiCode] : undefined;
  if (h.bucket === "crypto") return prices.crypto[priceKey(h)];
  return h.bucket === "other" && goldValue(h, prices) !== null ? prices.gold : undefined;
}

function dayChange(h: Holding, value: number, prices: PriceBook): number | null {
  const pct = quoteFor(h, prices)?.changePct;
  return pct === null || pct === undefined || pct <= -100 ? null : value - value / (1 + pct / 100);
}

const RISK_POINTS: Record<RiskRating, number> = { Low: 10, Moderate: 35, High: 65, "Very High": 95 };
export const BUCKET_ORDER: readonly BucketId[] = ["bank", "mutualFund", "crypto", "insurance", "other"];

export function ratingFromScore(score: number): RiskRating {
  if (score < 25) return "Low";
  if (score < 50) return "Moderate";
  if (score < 75) return "High";
  return "Very High";
}

const sum = <T,>(xs: readonly T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
const pctOf = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);
const weighted = <T extends { value: number }>(xs: readonly T[], f: (x: T) => number) => {
  const total = sum(xs, (x) => x.value);
  return total > 0 ? sum(xs, (x) => x.value * f(x)) / total : 0;
};

/** Share of long-term equity gains left taxable after the yearly ₹1.25L exemption. */
export function ltcgTaxableShare(funds: readonly MutualFundHolding[], prices: PriceBook, today: IsoDate, others: readonly OtherHolding[] = [], /** Exemption already used by sales this tax year. */ used = 0): number {
  const gains = sum(funds, (f) => Math.max(0, sum(
    fundLots(f, fundValue(f, prices).value, today).filter((l) => fundTaxClass(f.category, l.date, today) === "equityLong"),
    (l) => l.value - l.invested,
  ))) + sum(others, (o) =>
    o.kind === "Shares and equity ETFs" && addMonths(o.purchaseDate, TAX_RULES.equity.longTermMonths) < today
      ? Math.max(0, o.currentValue - o.invested)
      : 0,
  );
  return gains > 0 ? Math.max(0, gains - Math.max(0, TAX_RULES.equity.annualExemptionInr - used)) / gains : 0;
}

/** DICGC cover is per depositor per bank, so deposits are grouped by bank first. */
export function uninsuredDeposits(holdings: readonly BankHolding[], today: IsoDate): number {
  return sum([...depositsByBank(holdings, today).values()], (v) => Math.max(0, v - TAX_RULES.dicgcLimitInr));
}
export const bankKey = (h: Pick<BankHolding, "bankName" | "owner">) => `${ownerOf(h)}|${h.bankName.trim().toLowerCase().replace(/\s+/g, " ")}`;

/** Insured kinds of deposit, interest included, added up for each bank. */
export function depositsByBank(holdings: readonly BankHolding[], today: IsoDate): Map<string, number> {
  const perBank = new Map<string, number>();
  for (const h of holdings) {
    if (!DICGC_SCHEMES.has(h.schemeType)) continue;
    const key = bankKey(h);
    perBank.set(key, (perBank.get(key) ?? 0) + bankAccrual(h, today).value);
  }
  return perBank;
}

export const overlapGroup = (c: MfCategory) => (c === "Flexi Cap" || c === "Large Cap" ? "large-company" : c);

/** Funds that share a category, or that both hold mostly large companies. */
export function overlappingFunds(funds: readonly MutualFundHolding[]): number {
  const groups = new Map<string, number>();
  for (const f of funds) {
    if (!isEquityTaxed(f.category)) continue;
    const key = overlapGroup(f.category);
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  return sum([...groups.values()], (n) => (n > 1 ? n : 0));
}

function isEmergencyLiquid(h: Holding, today: IsoDate): boolean {
  if (h.bucket === "mutualFund") return h.category === "Debt";
  if (h.bucket !== "bank") return false;
  if (h.schemeType === "Savings") return true;
  return h.schemeType !== "SGB" && h.maturityDate !== null && daysBetween(today, h.maturityDate) <= NEAR_MATURITY_DAYS;
}

type FlagInputs = Pick<
  PortfolioMetrics,
  | "cryptoAllocationPct" | "liquidEmergencyPct" | "fdPostTaxRealReturn"
  | "singleAssetConcentrationPct" | "uninsuredDepositsInr" | "overlappingFundCount" | "totalValueInr"
>;

export function evaluateFlags(m: FlagInputs): RiskFlag[] {
  const has = m.totalValueInr > 0;
  const t = RISK_THRESHOLDS;
  return [
    { id: "cryptoVolatility", severity: "high", triggered: has && m.cryptoAllocationPct > t.cryptoAllocationPct },
    { id: "liquidityCrunch", severity: "high", triggered: has && m.liquidEmergencyPct < t.liquidEmergencyPct },
    {
      id: "concentration",
      severity: m.singleAssetConcentrationPct > 50 ? "high" : "medium",
      triggered: has && m.singleAssetConcentrationPct > t.singleAssetConcentrationPct,
    },
    {
      id: "inflationErosion", severity: "medium",
      triggered: m.fdPostTaxRealReturn !== null && m.fdPostTaxRealReturn < t.fdPostTaxRealReturn,
    },
    { id: "uninsuredDeposits", severity: "medium", triggered: m.uninsuredDepositsInr > 0 },
    { id: "fundOverlap", severity: "low", triggered: m.overlappingFundCount > 1 },
  ];
}

/** Points added to the value-weighted asset risk for each triggered flag. */
const FLAG_POINTS = { high: 8, medium: 5, low: 2 } as const;

export function analyzePortfolio(p: Portfolio, prices: PriceBook, today: IsoDate): PortfolioAnalysis {
  const { settings } = p;
  const banks = p.holdings.filter((h): h is BankHolding => h.bucket === "bank");
  const funds = p.holdings.filter((h): h is MutualFundHolding => h.bucket === "mutualFund");
  const policies = p.holdings.filter((h): h is InsuranceHolding => h.bucket === "insurance");
  const others = p.holdings.filter((h): h is OtherHolding => h.bucket === "other");
  const shares = new Map<Owner, number>();
  const shareOf = (h: Holding) => {
    const o = ownerOf(h);
    if (!shares.has(o)) shares.set(o, ltcgTaxableShare(sameOwner(funds, h), prices, today, sameOwner(others, h), p.sales?.length ? exemptionUsed(p.sales, o, today) : 0));
    return shares.get(o)!;
  };

  const drafts: Draft[] = p.holdings.map((h) => {
    const own = settingsFor(settings, h);
    return h.bucket === "bank" ? valueBank(h, own, today)
      : h.bucket === "mutualFund" ? valueFund(h, own, today, prices, shareOf(h))
        : h.bucket === "crypto" ? valueCrypto(h, own, today, prices)
          : h.bucket === "insurance" ? valueInsurance(h, sameOwner(policies, h), own, today)
            : valueOther(h, own, today, shareOf(h), prices);
  });
  const total = sum(drafts, (d) => d.value);
  const holdings: HoldingValuation[] = drafts.map((d, i) => ({
    ...d,
    dayChangeInr: dayChange(p.holdings[i], d.value, prices),
    weightPct: pctOf(d.value, total),
    realPct: realReturnPct(d.postTaxPct, settings.inflationPct),
  }));

  const buckets: BucketSummary[] = BUCKET_ORDER.map((bucket) => {
    const rows = holdings.filter((h) => h.bucket === bucket);
    const value = sum(rows, (r) => r.value);
    const post = weighted(rows, (r) => r.postTaxPct);
    const by = (c: LiquidityCode) => pctOf(sum(rows.filter((r) => r.liquidity === c), (r) => r.value), value);
    return {
      bucket,
      count: rows.length,
      invested: sum(rows, (r) => r.invested),
      value,
      weightPct: pctOf(value, total),
      preTaxPct: weighted(rows, (r) => r.preTaxPct),
      postTaxPct: post,
      realPct: realReturnPct(post, settings.inflationPct),
      taxIfRealised: sum(rows, (r) => r.taxIfRealised),
      liquidityPct: { instant: by("instant"), t2: by("t2"), locked: by("locked") },
      risk: ratingFromScore(weighted(rows, (r) => RISK_POINTS[r.risk])),
    };
  });
  const weightOf = (b: BucketId) => buckets.find((x) => x.bucket === b)!.weightPct;

  const termDeposits = holdings.filter((h) => h.subType === "FD" || h.subType === "RD");
  const fdPost = termDeposits.length ? weighted(termDeposits, (h) => h.postTaxPct) : null;
  const liquidIds = new Set(p.holdings.filter((h) => isEmergencyLiquid(h, today)).map((h) => h.id));
  const crypto = holdings.filter((h) => h.bucket === "crypto");
  const cryptoValue = sum(crypto, (h) => h.value);
  const equityIds = new Map(funds.filter((f) => isEquityTaxed(f.category)).map((f) => [f.id, f]));
  const equity = holdings.filter((h) => equityIds.has(h.id));
  const equityShort = sum(equity, (h) => {
    const f = equityIds.get(h.id)!;
    return sum(fundLots(f, h.value, today).filter((l) => fundTaxClass(f.category, l.date, today) === "equityShort"), (l) => l.value);
  });
  const postTax = weighted(holdings, (h) => h.postTaxPct);

  const partial = {
    taxSlabPct: settings.taxSlabPct,
    inflationPct: settings.inflationPct,
    totalValueInr: total,
    preTaxYieldPct: weighted(holdings, (h) => h.preTaxPct),
    postTaxYieldPct: postTax,
    realReturnPct: total > 0 ? realReturnPct(postTax, settings.inflationPct) : 0,
    lockedPct: pctOf(sum(holdings.filter((h) => h.liquidity === "locked"), (h) => h.value), total),
    bankPct: weightOf("bank"),
    mutualFundPct: weightOf("mutualFund"),
    cryptoAllocationPct: weightOf("crypto"),
    liquidEmergencyPct: pctOf(sum(holdings.filter((h) => liquidIds.has(h.id)), (h) => h.value), total),
    singleAssetConcentrationPct: holdings.reduce((m, h) => Math.max(m, h.weightPct), 0),
    fdPreTaxYieldPct: termDeposits.length ? weighted(termDeposits, (h) => h.preTaxPct) : null,
    fdPostTaxYieldPct: fdPost,
    fdPostTaxRealReturn: fdPost === null ? null : realReturnPct(fdPost, settings.inflationPct),
    uninsuredDepositsInr: uninsuredDeposits(banks, today),
    overlappingFundCount: overlappingFunds(funds),
    equityShortTermPct: pctOf(equityShort, sum(equity, (h) => h.value)),
    cryptoUnrealisedGainInr: sum(crypto, (h) => Math.max(0, h.value - h.invested)),
    cryptoUnrealisedLossInr: sum(crypto, (h) => Math.max(0, h.invested - h.value)),
    cryptoTaxIfSoldInr: sum(crypto, (h) => h.taxIfRealised),
    cryptoTdsIfSoldInr: (cryptoValue * TAX_RULES.crypto.tdsPct) / 100,
  };
  const flags = evaluateFlags(partial);
  const riskScore = total > 0
    ? Math.min(100, Math.round(
        weighted(holdings, (h) => RISK_POINTS[h.risk]) +
        sum(flags.filter((f) => f.triggered), (f) => FLAG_POINTS[f.severity]),
      ))
    : 0;

  const moved = holdings.filter((h) => h.dayChangeInr !== null);
  const day = moved.length ? { changeInr: sum(moved, (h) => h.dayChangeInr!), count: moved.length } : null;
  return { holdings, buckets, flags, day, riskRating: ratingFromScore(riskScore), metrics: { ...partial, riskScore } };
}
