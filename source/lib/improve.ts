/**
 * Ways to Improve. Each tip says what a step does in the visitor's own rupees, and never names a product.
 * An area with nothing to point out stays empty, and no area shows more than five.
 */
import { advanceTax, taxYearOf } from "./advanceTax";
import { costOfWaiting, levers } from "./calc";
import { addMonths, daysBetween, monthsBetween } from "./dates";
import { formatDate, formatInr, formatPct } from "./format";
import { closeSooner, spareMoney } from "./loans";
import { bankAccrual, bankKey, depositsByBank, effectiveTaxPct, isEquityTaxed, overlapGroup, ownerOf, premiumsPaid } from "./mathEngine";
import { coverFacts, EMERGENCY_MONTHS, emergencyMonths, goalFacts, linkedGoals, loanBalance } from "./money";
import { typicalFdRate } from "./rates";
import { owedBy, reportFor } from "./sales";
import { isShare } from "./shares";
import { RISK_THRESHOLDS, TAX_RULES } from "./taxRules";
import type { BankHolding, InsuranceHolding, IsoDate, MutualFundHolding, Portfolio, PortfolioAnalysis } from "./types";

export const AREAS = ["loans", "emergency", "deposits", "funds", "insurance", "shares", "gold", "crypto", "tax", "goals", "retirement"] as const;
export type Area = (typeof AREAS)[number];
export const AREA_NAMES: Record<Area, string> = { loans: "Loans", emergency: "Emergency money", deposits: "Deposits", funds: "Mutual funds", insurance: "Insurance", shares: "Shares", gold: "Gold", crypto: "Crypto", tax: "Tax", goals: "Goals", retirement: "Retirement" };
/** The calculator that belongs to each area. */
export const AREA_CALC: Record<Area, readonly [string, string]> = {
  loans: ["#plan/loans", "Loan tools"], emergency: ["#calc/gap", "Fill the Gap"], deposits: ["#calc/idle", "Idle Money"], funds: ["#calc/sip", "SIP Step-Up"], insurance: ["#calc/policy", "Keep, Stop or Surrender?"],
  shares: ["#calc/halves", "What If It Halves?"], gold: ["#calc/gold", "Jewellery or Gold Fund?"], crypto: ["#calc/coin", "After-Tax Sale"], tax: ["#calc/deductions", "Deductions Left This Year"], goals: ["#calc/waiting", "Cost of Waiting"], retirement: ["#calc/levers", "Which Change Helps Most?"],
};
export interface Tip { id: string; title: string; detail: string; href?: string; link?: string }
export const MOST_TIPS = 5;
const SOON_DAYS = 60;

export function waysToImprove(p: Portfolio, a: PortfolioAnalysis, today: IsoDate): Record<Area, Tip[]> {
  const out = Object.fromEntries(AREAS.map((x) => [x, [] as Tip[]])) as Record<Area, Tip[]>;
  const add = (area: Area, id: string, title: string, detail: string, href?: string, link?: string) => out[area].push({ id: `${area}-${id}`, title, detail, ...(href ? { href, link } : {}) });
  const value = new Map(a.holdings.map((v) => [v.id, v]));
  const val = (id: string) => value.get(id)?.value ?? 0;
  const total = a.metrics.totalValueInr;
  const spend = p.monthlyExpenses ?? 0;
  const ready = (total * a.metrics.liquidEmergencyPct) / 100;
  const soon = (d: IsoDate | null) => d !== null && d >= today && daysBetween(today, d) <= SOON_DAYS;
  const banks = p.holdings.filter((h): h is BankHolding => h.bucket === "bank");
  const funds = p.holdings.filter((h): h is MutualFundHolding => h.bucket === "mutualFund");
  const policies = p.holdings.filter((h): h is InsuranceHolding => h.bucket === "insurance");
  const shares = p.holdings.filter(isShare);
  const slabKeep = 1 - effectiveTaxPct(p.settings.taxSlabPct, true) / 100;

  // Loans: the dearest one that can be ended sooner
  for (const l of [...(p.loans ?? [])].filter((x) => loanBalance(x, today) > 0).sort((x, y) => y.ratePct - x.ratePct)) {
    const best = closeSooner(l, today, spareMoney(p, a), formatInr)[0];
    if (l.emi <= 0 || !best) add("loans", l.id, `${l.name} is not getting smaller`, l.emi > 0 ? "The EMI does not cover the interest, so what you owe grows." : "No monthly payment is entered, so interest keeps adding up.", "#plan/loans", "Open Loans");
    else add("loans", l.id, `${l.name} could end ${span(best.months)} sooner`, `${best.title}. It saves ${formatInr(best.interest)} of interest.`, "#plan/loans", "See every way");
  }

  // Emergency money
  if (!spend && total > 0) add("emergency", "spend", "Your monthly spending is not entered", "Without it, nobody can say how long your ready money lasts.", "#plan/ready", "Enter it");
  else if (spend && emergencyMonths(a, spend) < EMERGENCY_MONTHS.usual) add("emergency", "gap", `${formatInr(EMERGENCY_MONTHS.usual * spend - ready)} short of ${EMERGENCY_MONTHS.usual} months`, `Your ready money lasts ${emergencyMonths(a, spend).toFixed(1)} months. The calculator spreads the gap over the months you choose.`, "#calc/gap", "Fill the Gap");

  // Deposits
  for (const [key, sum] of depositsByBank(banks, today)) if (sum > TAX_RULES.dicgcLimitInr) { const h = banks.find((b) => bankKey(b) === key)!; add("deposits", `ins-${h.id}`, `${formatInr(sum - TAX_RULES.dicgcLimitInr)} at ${h.bankName} is not insured`, `Insurance covers ₹5 lakh per person at each bank, interest included.${ownerOf(h) === "Self" ? "" : ` This is ${ownerOf(h)}'s.`}`); }
  for (const h of banks) {
    if (h.maturityDate && h.maturityDate < today) add("deposits", `old-${h.id}`, `${h.bankName} ${h.schemeType} has matured`, `It ended on ${formatDate(h.maturityDate)}. Money left there usually earns much less.`);
    else if (soon(h.maturityDate)) add("deposits", `soon-${h.id}`, `${h.bankName} ${h.schemeType} matures on ${formatDate(h.maturityDate!)}`, "Many banks renew it by themselves, at that day's rate, unless told otherwise.", "#plan/events", "FD Maturing");
  }
  const savings = banks.filter((h) => h.schemeType === "Savings");
  const saved = savings.reduce((s, h) => s + bankAccrual(h, today).value, 0);
  const spare = spend ? Math.min(saved, spareMoney(p, a)) : 0;
  if (spare >= 25_000) {
    const rate = savings.reduce((s, h) => s + bankAccrual(h, today).value * h.ratePct, 0) / saved;
    const gap = (spare * Math.max(0, typicalFdRate(1) - rate) * slabKeep) / 100;
    if (gap >= 100) add("deposits", "idle", `${formatInr(spare)} of savings sits idle`, `It is above ${EMERGENCY_MONTHS.usual} months of spending. At a one-year deposit rate it would earn about ${formatInr(gap)} more a year after tax.`, "#calc/idle", "Idle Money");
  }

  // Funds
  for (const h of funds) if (/\bregular\b/i.test(h.schemeName) && h.amfiCode) add("funds", `reg-${h.id}`, "This one is a regular plan", `${h.schemeName} pays a distributor from your money every year. The direct plan holds the same investments without that cost.`, `#explore/fundcheck/${h.amfiCode}`, "See the cost in rupees");
  const groups = new Map<string, MutualFundHolding[]>();
  for (const h of funds) { const k = overlapGroup(h.category); groups.set(k, [...(groups.get(k) ?? []), h]); }
  for (const [k, g] of groups) if (g.length > 1) add("funds", `same-${k}`, `${g.length} funds may hold the same companies`, `${g.map((x) => x.schemeName.split(" - ")[0]).join(", ")}. A second fund of a kind adds less spread than it looks.`);
  for (const h of funds) if (!h.sip && !h.lots && isEquityTaxed(h.category)) { const on = addMonths(h.purchaseDate, 12); if (soon(on) && val(h.id) > h.invested) add("funds", `long-${h.id}`, `Lower tax after ${formatDate(on)}`, `Gains on ${h.schemeName.split(" - ")[0]} are taxed at 20% until then and 12.5% later. Most exit loads end around the same time.`); }

  // Insurance
  const own = <T extends { owner?: string }>(xs: readonly T[] | undefined) => (xs ?? []).filter((x) => !x.owner || x.owner === "Self");
  const owed = own(p.loans).reduce((s, l) => s + loanBalance(l, today), 0);
  const emis = own(p.loans).reduce((s, l) => s + (loanBalance(l, today) > 0 ? l.emi : 0), 0);
  const cover = (p.cover?.life ?? 0) + own(policies).reduce((s, h) => s + h.sumAssured, 0);
  if (p.cover && spend) { const need = coverFacts(cover, owed, emis, spend).spend * 12 * p.cover.years + owed; if (need > cover) add("insurance", "cover", `Life cover is ${formatInr(need - cover)} short`, `That is against ${p.cover.years} years of family spending and your loans, as you entered them.`, "#plan/ready", "Open Cover Check"); }
  else if (owed > cover) add("insurance", "cover", "Your loans are larger than your life cover", `You owe ${formatInr(owed)}, and ${cover > 0 ? `the policies listed cover ${formatInr(cover)}` : "no life cover is noted here"}.`, "#plan/ready", "Open Cover Check");
  const fd = typicalFdRate(5) * slabKeep;
  for (const h of policies) {
    const v = value.get(h.id);
    const left = Math.max(0, h.premiumYears - premiumsPaid(h, today));
    if (v && h.maturityDate > today && v.postTaxPct < fd) add("insurance", `low-${h.id}`, `${h.policyName} earns about ${formatPct(v.postTaxPct)} a year`, `A five-year deposit leaves about ${formatPct(fd)} after your tax. ${left > 0 ? `${left} premiums of ${formatInr(h.annualPremium)} are still to come. ` : ""}The policy also carries life cover.`, "#calc/policy", "Keep, Stop or Surrender?");
    const next = left > 0 ? addMonths(h.startDate, premiumsPaid(h, today) * 12) : null;
    if (soon(next)) add("insurance", `due-${h.id}`, `${formatInr(h.annualPremium)} is due on ${formatDate(next!)}`, `For ${h.policyName}. A missed premium can stop the cover.`);
  }

  // Shares
  const inShares = shares.reduce((s, h) => s + val(h.id), 0);
  const byName = new Map<string, number>();
  const bySector = new Map<string, number>();
  for (const h of shares) { byName.set(h.name, (byName.get(h.name) ?? 0) + val(h.id)); if (h.sector && h.sector !== "Not set" && h.sector !== "ETF or index fund") bySector.set(h.sector, (bySector.get(h.sector) ?? 0) + val(h.id)); }
  const isFund = (n: string) => shares.some((h) => h.name === n && h.sector === "ETF or index fund");
  for (const [n, v] of [...byName].sort((x, y) => y[1] - x[1])) if (!isFund(n) && total > 0 && v / total > 0.1) add("shares", `one-${n}`, `${n} is ${formatPct((v / total) * 100, 0)} of everything you own`, `If it halved, ${formatInr(v / 2)} would be gone. One company can do that in any market.`, "#calc/halves", "What If It Halves?");
  for (const [n, v] of bySector) if (inShares > 0 && v / inShares > 0.4 && byName.size > 2) add("shares", `sec-${n}`, `${formatPct((v / inShares) * 100, 0)} of your shares are in ${n.toLowerCase()}`, "Companies in one industry often fall together.");
  for (const h of shares) if (h.employer) add("shares", `job-${h.id}`, "Your salary and these shares depend on one company", `${formatInr(val(h.id))} is in ${h.name}.`);

  // Gold
  const physical = p.holdings.filter((h) => h.bucket === "other" && h.kind === "Gold");
  const metal = physical.reduce((s, h) => s + val(h.id), 0);
  if (metal >= 200_000) add("gold", "locker", `${formatInr(metal)} is in physical gold`, "A bank does not insure what is in its lockers. Home insurance can cover jewellery if it is listed in the policy.");
  for (const h of physical) if (h.bucket === "other" && !h.grams) add("gold", `g-${h.id}`, `${h.name} has no weight entered`, "With grams and purity, its value follows the gold price by itself.", "#portfolio", "Edit it in My portfolio");

  // Crypto
  const coins = p.holdings.flatMap((h) => (h.bucket === "crypto" ? [{ h, v: value.get(h.id) }] : []));
  const share = a.metrics.cryptoAllocationPct;
  if (share > RISK_THRESHOLDS.cryptoAllocationPct) add("crypto", "share", `Crypto is ${formatPct(share, 0)} of everything`, "It has no regulator in India, and falls of more than half have happened several times.", "#plan/mix", "My Target Mix");
  const tax = coins.reduce((s, c) => s + (c.v?.taxIfRealised ?? 0), 0);
  if (tax > 0) add("crypto", "tax", `${formatInr(tax)} of the value is tax`, "It would be due if all of it were sold today. A loss on one coin does not lower it.", "#calc/coin", "After-Tax Sale");
  if (coins.some((c) => c.h.venue === "Offshore exchange")) add("crypto", "off", "Some of it is on an offshore exchange", "If withdrawals stop, there is no Indian regulator to go to. Foreign holdings also have to be shown in the tax return.");

  // Tax
  const year = taxYearOf(today);
  const sold = reportFor(p, year);
  const typed = p.advanceTax?.year === year ? p.advanceTax : { year, short: 0, long: 0, crypto: 0, other: 0, tds: 0, paid: 0, senior: p.advanceTax?.senior ?? false };
  const adv = advanceTax(p.holdings, p.settings, typed, today, sold, owedBy(p, year));
  const next = adv.rows.find((r) => !r.past);
  if (adv.due && next && next.left > 0) add("tax", "advance", `${formatInr(next.left)} of advance tax by ${formatDate(next.date)}`, "On your income outside salary. Late amounts can cost 1% a month.", "#plan/tax", "Open the planner");
  if (sold.crypto.tds > 0) add("tax", "tds", `${formatInr(sold.crypto.tds)} of crypto TDS to claim`, "It counts towards your tax, but only if the return shows it.", "#sold", "What I Sold");
  if (sold.carryShort + sold.carryLong > 0) add("tax", "loss", `${formatInr(sold.carryShort + sold.carryLong)} of losses can be carried forward`, "Only if the return for this year is filed on time. They can lower tax on gains for 8 years.", "#sold", "What I Sold");
  const end = `${year + 1}-03-31`;
  if (daysBetween(today, end) <= 95) add("tax", "march", `The tax year ends on ${formatDate(end)}`, "In the old regime, deductions not used by then are lost. In the new one there is little to use.", "#calc/deductions", "Deductions Left This Year");

  // Goals
  for (const g of linkedGoals(p.goals, a)) {
    if (g.date <= today) { add("goals", g.id, `${g.name} has a date in the past`, "Its figures no longer mean anything until the date is changed.", "#plan/goals", "Open Goals"); continue; }
    const f = goalFacts(g, p.settings.inflationPct, today);
    const months = monthsBetween(today, g.date);
    if (f.gap <= 0 || months < 1) continue;
    const w = costOfWaiting({ target: f.futureCost, have: g.saved, months, wait: 12, growthPct: 0 });
    add("goals", g.id, `${g.name} is ${formatInr(f.gap)} short`, `${formatInr(w.now)} a month closes it, with no growth counted.${w.later === null ? "" : ` Starting a year later makes it ${formatInr(w.later)}.`}`, "#calc/waiting", "Cost of Waiting");
  }

  // Retirement
  if (p.retirement) {
    const l = levers(p.retirement, p.settings.inflationPct, { years: 2, morePct: 10, lessPct: 10 });
    const best = l.ways[0];
    if (!l.now.capped && l.now.years < 30 && best.years > l.now.years) add("retirement", "lever", `${best.name}: ${best.capped ? "over 70" : best.years.toFixed(1)} years instead of ${l.now.years.toFixed(1)}`, "That is how long the money lasts, at the growth rates you typed. It helps more than the other two changes.", "#calc/levers", "Which Change Helps Most?");
  }
  for (const x of AREAS) out[x] = out[x].slice(0, MOST_TIPS);
  return out;
}
const span = (m: number) => (m < 24 ? `${m} month${m === 1 ? "" : "s"}` : `${(m / 12).toFixed(1)} years`);
