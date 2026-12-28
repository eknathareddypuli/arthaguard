/**
 * Cautions shown beside single things: one holding, a form being filled in, a bank, a fund, a token, a swap.
 * Plain rules on the visitor's own figures. They state facts and never say what to do with the money.
 */
import type { AssetType } from "./catalog";
import { exitFacts, type ExitFacts } from "./compare";
import { addMonths, daysBetween, yearsBetween } from "./dates";
import { formatDate, formatInr, formatPct, shortInr } from "./format";
import { holdingTag } from "./freshness";
import type { Coin, FundStats } from "./marketData";
import { analyzePortfolio, bankKey, cryptoAmounts, depositsByBank, fundTaxClass, instalmentsSince, isEquityTaxed, overlapGroup, ownerOf, policyReturns, premiumsPaid, quoteFor, sameOwner, settingsFor } from "./mathEngine";
import { RATES, typicalFdRate } from "./rates";
import { companyPct, isCompany, isShare, sectorFlagged, sectorMix, SHARE_LIMITS } from "./shares";
import { RISK_THRESHOLDS, TAX_RULES } from "./taxRules";
import type { BankHolding, Holding, HoldingValuation, InsuranceHolding, IsoDate, MfCategory, MutualFundHolding, PortfolioAnalysis, PriceBook, RiskRating, Settings, Severity } from "./types";

export interface Caution { id: string; severity: Severity; text: string }
const c = (id: string, severity: Severity, text: string): Caution => ({ id, severity, text });
const ORDER = { high: 0, medium: 1, low: 2 } as const;
export const sorted = (xs: Caution[]) => [...xs].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);

const RANK: Record<RiskRating, number> = { Low: 0, Moderate: 1, High: 2, "Very High": 3 };
/** Points above the usual bank rate that call for a closer look. */
export const HIGH_RATE_GAP = 1;
const SHARP_MOVE_PCT = 10;
const SOON_DAYS = 30;
const TAX_SOON_DAYS = 45;
const s = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** "Your", or "Spouse's". */
const whose = (h: Holding) => (ownerOf(h) === "Self" ? "Your" : `${ownerOf(h)}'s`);
const banksIn = (hs: readonly Holding[]) => hs.filter((h): h is BankHolding => h.bucket === "bank");

export interface Context { holdings: readonly Holding[]; analysis: PortfolioAnalysis; settings: Settings; prices: PriceBook; today: IsoDate; now?: Date }

/** First day the long-term rate applies to an equity fund still in its first year. */
export function longTermFrom(h: MutualFundHolding, today: IsoDate): IsoDate | null {
  if (h.sip || (h.lots?.length ?? 0) > 1) return null; // each instalment has a date of its own
  return fundTaxClass(h.category, h.purchaseDate, today) === "equityShort" ? addMonths(h.purchaseDate, TAX_RULES.equity.longTermMonths) : null;
}

function rateCaution(rate: number, years: number): Caution | null {
  const usual = typicalFdRate(years);
  if (rate <= usual + HIGH_RATE_GAP) return null;
  return c("highRate", "medium", `${formatPct(rate, 2)} is well above the ${formatPct(usual, 2)} that is typical for this term. Check that the bank has an RBI licence and DICGC cover, and read the terms.`);
}

export function holdingCautions(h: Holding, v: HoldingValuation, x: Context): Caution[] {
  const { holdings, prices, today } = x;
  const settings = settingsFor(x.settings, h);
  const out: (Caution | null)[] = [];
  const exit = exitFacts(h, v, holdings, settings, today);
  const exitCost = exit.tax + (v.value * exit.costPct) / 100;

  if (v.weightPct > RISK_THRESHOLDS.singleAssetConcentrationPct && holdings.length > 1) out.push(c("size", v.weightPct > 50 ? "high" : "medium", `This one holding is ${formatPct(v.weightPct)} of everything you listed. The caution line is ${RISK_THRESHOLDS.singleAssetConcentrationPct}%.`));
  const tag = holdingTag(h, v, prices, x.now);
  if (tag.old) out.push(c("oldPrice", "medium", isShare(h) ? `You entered this price more than ${SHARE_LIMITS.priceOldDays} days ago, so the totals may be out of date.` : v.valuedBy === "entered" ? "You typed this value more than 90 days ago, so the totals may be out of date." : v.valuedBy === "unavailable" ? "No price was found, so this is counted at what you paid." : `${tag.text}. The totals use it until a newer one arrives.`));

  if (h.bucket === "bank") {
    const total = depositsByBank(banksIn(holdings), today).get(bankKey(h)) ?? 0;
    const insured = h.schemeType === "FD" || h.schemeType === "RD" || h.schemeType === "Savings";
    if (insured && total > TAX_RULES.dicgcLimitInr) out.push(c("uninsured", "medium", `${whose(h)} deposits at ${h.bankName} add up to ${formatInr(total)}. ${formatInr(total - TAX_RULES.dicgcLimitInr)} is above the ₹5L insured limit.`));
    const left = h.maturityDate ? daysBetween(today, h.maturityDate) : null;
    if (left !== null && left <= 0) out.push(c("matured", "medium", "This has matured. Money left in a matured deposit usually earns much less."));
    else if (left !== null && left <= SOON_DAYS) out.push(c("maturing", "medium", `Matures in ${s(left, "day")}. Some banks renew it on their own unless told otherwise.`));
    if ((h.schemeType === "FD" || h.schemeType === "RD") && h.maturityDate) out.push(rateCaution(h.ratePct, yearsBetween(h.startDate, h.maturityDate)));
    if (h.schemeType !== "SGB" && (left === null || left > 0) && Number(v.realPct.toFixed(1)) < 0) out.push(c("inflation", "low", `After tax and ${formatPct(settings.inflationPct)} inflation, it loses ${formatPct(-v.realPct)} of buying power a year.`));
    if (exit.costPct > 0 && !exit.blocked && (left === null || left > 0)) out.push(c("exit", "low", `Closing it today could cost about ${formatInr(exitCost)}.`));
  }

  if (h.bucket === "mutualFund") {
    const missed = instalmentsSince(h, today);
    if (missed) out.push(c("sipUpdate", "medium", `${s(missed, "instalment")} may have gone out since you last updated this. Edit it and save to count ${missed === 1 ? "it" : "them"}.`));
    const long = longTermFrom(h, today);
    if (long && daysBetween(today, long) <= TAX_SOON_DAYS) out.push(c("taxDate", "medium", `The lower long-term tax rate starts after ${formatDate(long)}, ${s(Math.max(0, daysBetween(today, long)), "day")} from now.`));
    if ((long || exit.costPct > 0) && exitCost > 0) out.push(c("exit", "low", `Leaving today could cost about ${formatInr(exitCost)} in tax and exit load.`));
    const twins = holdings.filter((o) => o.id !== h.id && o.bucket === "mutualFund" && isEquityTaxed(o.category) && isEquityTaxed(h.category) && overlapGroup(o.category) === overlapGroup(h.category)).length;
    if (twins) out.push(c("overlap", "low", `${s(twins, "other fund")} of yours may hold many of the same companies.`));
  }

  if (h.bucket === "crypto") {
    const a = cryptoAmounts(h, prices);
    if (a.valuedBy !== "unavailable" && a.value < a.invested) out.push(c("loss", "medium", `Down ${formatInr(a.invested - a.value)}. This loss cannot be set off against any gain, not even on another token.`));
    const move = quoteFor(h, prices)?.changePct ?? 0;
    if (Math.abs(move) >= SHARP_MOVE_PCT) out.push(c("sharp", "high", `The price moved ${formatPct(move, 1, true)} in 24 hours.`));
    if (h.venue === "Offshore exchange") out.push(c("offshore", "medium", "Offshore platforms are outside Indian rules. If one stops withdrawals, there is no Indian regulator to go to."));
  }

  if (h.bucket === "insurance" && h.maturityDate > today) {
    const r = policyReturns(h, sameOwner(holdings, h).filter((o): o is InsuranceHolding => o.bucket === "insurance"), settings, today);
    if (r.wholePostTaxPct < settings.inflationPct) out.push(c("inflation", "medium", `Kept to maturity it earns ${formatPct(r.wholePostTaxPct)} a year, below your ${formatPct(settings.inflationPct)} inflation. Its life cover is not counted in that.`));
    if (r.reason) out.push(c("taxable", "medium", `The payout looks taxable, because ${r.reason}.`));
    const paid = premiumsPaid(h, today) * h.annualPremium;
    if (v.value < paid) out.push(c("exit", "low", `Ending it today would return ${formatInr(v.value)} of the ${formatInr(paid)} paid.`));
  }

  if (h.bucket === "other") {
    if (h.kind === "Gold" && !h.grams) out.push(c("grams", "low", "This value stays as you typed it. With the weight in grams it follows the gold price."));
    if (h.kind === "Shares and equity ETFs" && !isShare(h)) out.push(c("manual", "low", "Share prices are not live here. Enter each share separately to see company and sector cautions."));
    if (isCompany(h)) {
      const pct = companyPct(h, holdings, x.analysis.holdings);
      if (pct > SHARE_LIMITS.companyPct && holdings.length > 1) out.push(c("company", "high", `This one company is ${formatPct(pct)} of everything you listed. The caution line is ${SHARE_LIMITS.companyPct}%.`));
      const row = sectorMix(holdings, x.analysis.holdings).rows.find((r) => r.sector === h.sector);
      if (row && sectorFlagged(row) && holdings.filter(isShare).length > 1) out.push(c("sector", "medium", `${row.sector} is ${formatPct(row.pct)} of your shares. The caution line is ${SHARE_LIMITS.sectorPct}%.`));
      if (h.employer) out.push(c("employer", "medium", "Your salary and this saving depend on the same company."));
      if (holdings.some((o) => o.bucket === "mutualFund" && overlapGroup(o.category) === "large-company")) out.push(c("overlap", "low", "Your large-company funds may already hold this share."));
      if (h.dateGuessed) out.push(c("dateGuess", "low", "The buy date came from the import, not from your broker's file. Correct it for the right tax."));
    }
    if (isShare(h)) {
      const long = addMonths(h.purchaseDate, TAX_RULES.equity.longTermMonths);
      const left = daysBetween(today, long);
      if (!h.dateGuessed && left >= 0 && left <= TAX_SOON_DAYS) out.push(c("taxDate", "medium", `The lower long-term tax rate starts after ${formatDate(long)}, ${s(left, "day")} from now.`));
    }
  }
  return sorted(out.filter((q): q is Caution => q !== null));
}

/** What changes if this holding is saved. Shown while the form is still open. */
export function draftCautions(h: Holding, x: Omit<Context, "analysis">): Caution[] {
  const { settings, prices, today } = x;
  const others = x.holdings.filter((o) => o.id !== h.id);
  const run = (holdings: Holding[]) => analyzePortfolio({ version: 1, settings, holdings }, prices, today);
  const before = run(others);
  const all = [...others, h];
  const after = run(all);
  const v = after.holdings.find((o) => o.id === h.id)!;
  const out: Caution[] = [];
  const m = after.metrics;
  if (h.bucket === "bank" && m.uninsuredDepositsInr > before.metrics.uninsuredDepositsInr + 1) {
    const total = depositsByBank(banksIn(all), today).get(bankKey(h)) ?? 0;
    out.push(c("uninsured", "high", `This takes ${ownerOf(h) === "Self" ? "" : `${ownerOf(h)}'s money at `}${h.bankName} to ${formatInr(total)}, above the ₹5L insured limit. ${formatInr(total - TAX_RULES.dicgcLimitInr)} would have no insurance.`));
  }
  if (h.bucket === "crypto" && others.length && m.cryptoAllocationPct > RISK_THRESHOLDS.cryptoAllocationPct) out.push(c("cryptoShare", "high", `This makes crypto ${formatPct(m.cryptoAllocationPct)} of your money. The caution line is ${RISK_THRESHOLDS.cryptoAllocationPct}%.`));
  if (others.length && before.metrics.liquidEmergencyPct >= RISK_THRESHOLDS.liquidEmergencyPct && m.liquidEmergencyPct < RISK_THRESHOLDS.liquidEmergencyPct) out.push(c("emergency", "medium", `Your emergency money would drop to ${formatPct(m.liquidEmergencyPct)} of the total. The caution line is ${RISK_THRESHOLDS.liquidEmergencyPct}%.`));
  if (h.bucket === "crypto") out.push(c("cryptoRules", "low", "Gains are taxed at 30%, 1% TDS is taken on sales, and losses cannot be set off."));
  const seen = new Set(out.map((o) => o.id));
  const rest = holdingCautions(h, v, { ...x, holdings: all, analysis: after }).filter((o) => !seen.has(o.id) && !["exit", "grams", "manual"].includes(o.id));
  return sorted([...out, ...rest]);
}

/* ---------- things not owned yet ---------- */

export function bankCautions(b: (typeof RATES.bankFd.banks)[number], term: "y1" | "y3" | "y5"): Caution[] {
  const usual = typicalFdRate(Number(term[1]));
  const out: Caution[] = [];
  if (b[term] > usual + HIGH_RATE_GAP) out.push(c("highRate", "medium", `${formatPct(b[term] - usual, 2)} above the usual rate`));
  if (b.type === "Small finance") out.push(c("small", "low", "Small finance bank"));
  return out;
}

const SMALL_MARKET_INR = 5_000 * 1e7;
export function coinCautions(x: Coin): Caution[] {
  const out: Caution[] = [];
  if (x.change1d !== null && Math.abs(x.change1d) >= SHARP_MOVE_PCT) out.push(c("sharp", "high", `Moved ${formatPct(x.change1d, 1, true)} in a day`));
  if (x.fromPeakPct !== null && x.fromPeakPct <= -80) out.push(c("peak", "medium", `Lost ${formatPct(-x.fromPeakPct, 0)} from its peak`));
  if (x.marketCap > 0 && x.marketCap < SMALL_MARKET_INR) out.push(c("small", "medium", `Small, at ${shortInr(x.marketCap)}: a few large trades can move it`));
  return out;
}

export function fundCautions(f: FundStats, category: MfCategory, holdings: readonly Holding[]): Caution[] {
  const out: Caution[] = [];
  if (f.worstFallPct <= -30) out.push(c("fall", "high", `Fell ${formatPct(-f.worstFallPct, 0)} within the last 5 years`));
  if (f.y3 === null) out.push(c("new", "medium", "Under 3 years of history"));
  const twins = isEquityTaxed(category) ? holdings.filter((h) => h.bucket === "mutualFund" && isEquityTaxed(h.category) && overlapGroup(h.category) === overlapGroup(category)).length : 0;
  if (twins) out.push(c("overlap", "low", `Similar to ${s(twins, "fund")} you own`));
  return out;
}

export function swapCautions(h: Holding, v: HoldingValuation, alt: AssetType, years: number, facts: ExitFacts, today: IsoDate): Caution[] {
  const out: Caution[] = [];
  if (facts.blocked) out.push(c("locked", "high", facts.blocked));
  if (h.bucket === "insurance") {
    out.push(c("cover", "high", `Life cover of ${formatInr(h.sumAssured)} ends when the policy does. New cover usually costs more with age, and may need a health check.`));
    const paid = premiumsPaid(h, today) * h.annualPremium;
    if (v.value < paid) out.push(c("surrender", "medium", `You have paid ${formatInr(paid)}, and it would return ${formatInr(v.value)} today.`));
  }
  if (h.bucket === "bank") {
    if (h.schemeType === "SGB" && h.originalSubscriber) out.push(c("benefit", "high", "Gains on this bond are tax-free only if you keep it to maturity."));
    if ((h.schemeType === "PPF" || h.schemeType === "SSY") && alt.tax !== "free") out.push(c("benefit", "medium", `${h.schemeType} interest is tax-free. ${alt.name} is taxed.`));
  }
  if (h.bucket === "other" && h.kind === "EPF" && alt.tax !== "free") out.push(c("benefit", "medium", `EPF interest is mostly tax-free. ${alt.name} is taxed.`));
  if (h.bucket === "mutualFund") {
    const long = longTermFrom(h, today);
    if (long) out.push(c("taxDate", "medium", `Gains are taxed at 20% until ${formatDate(long)}, and at 12.5% after it.`));
  }
  if (alt.lockYears > years) out.push(c("newLock", "high", `${alt.name} locks money for longer than your ${s(years, "year")}: ${alt.lockText.replace(/^None.*/, "no lock-in")}.`));
  if (RANK[alt.risk] - RANK[v.risk] >= 2) out.push(c("risk", "high", `Risk goes from ${v.risk} to ${alt.risk}.`));
  if (alt.id === "bank-fd" && v.value > TAX_RULES.dicgcLimitInr) out.push(c("uninsured", "medium", "In one bank, only ₹5L of this would be insured."));
  if (alt.id === "crypto") out.push(c("crypto", "high", "Crypto is unregulated in India, and losses cannot be set off."));
  return sorted(out);
}

/* ---------- dates ---------- */

export interface Reminder { id: string; date: IsoDate; label: string; text: string }

export function reminders(holdings: readonly Holding[], analysis: PortfolioAnalysis, today: IsoDate): Reminder[] {
  const out: Reminder[] = [];
  const near = (d: IsoDate, days: number) => { const n = daysBetween(today, d); return n >= 0 && n <= days; };
  for (const h of holdings) {
    const label = analysis.holdings.find((v) => v.id === h.id)?.label ?? "";
    if (h.bucket === "bank" && h.maturityDate && near(h.maturityDate, SOON_DAYS)) out.push({ id: `${h.id}-m`, date: h.maturityDate, label, text: `${h.schemeType} matures` });
    if (h.bucket === "mutualFund") { const d = longTermFrom(h, today); if (d && near(d, TAX_SOON_DAYS)) out.push({ id: `${h.id}-t`, date: d, label, text: "Lower long-term tax rate starts after this date" }); }
    if (isShare(h) && !h.dateGuessed) { const d = addMonths(h.purchaseDate, TAX_RULES.equity.longTermMonths); if (near(d, TAX_SOON_DAYS)) out.push({ id: `${h.id}-t`, date: d, label, text: "Lower long-term tax rate starts after this date" }); }
    if (h.bucket === "insurance") {
      if (near(h.maturityDate, SOON_DAYS)) out.push({ id: `${h.id}-m`, date: h.maturityDate, label, text: "Policy matures" });
      const due = premiumsPaid(h, today);
      const next = addMonths(h.startDate, due * 12);
      if (due < h.premiumYears && near(next, SOON_DAYS)) out.push({ id: `${h.id}-p`, date: next, label, text: `Premium of ${formatInr(h.annualPremium)} due` });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}
