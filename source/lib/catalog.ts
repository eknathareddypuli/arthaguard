/** Kinds of investment, never named products. Facts and rates only; rates come from lib/rates.json. */
import { RATES, typicalFdRate } from "./rates";
import { effectiveTaxPct, postTaxYieldPct } from "./mathEngine";
import type { RiskRating, Settings } from "./types";

export type Goal = "emergency" | "short" | "income" | "growth" | "child" | "retirement";
export type TaxKind = "slab" | "free" | "market";

export interface AssetType {
  id: string;
  name: string;
  group: "Government" | "Bank" | "Mutual funds" | "Retirement" | "Gold and shares" | "Insurance" | "Crypto";
  /** Fixed rate now, % a year. null for anything that moves with markets. */
  rate(years: number): number | null;
  rateNote?: string;
  tax: TaxKind;
  taxText: string;
  /** Years before the money can normally be taken out. */
  lockYears: number;
  lockText: string;
  /** Shorter than this, normal ups and downs could decide the result. */
  minYears: number;
  risk: RiskRating;
  protection: string;
  goals: Goal[];
  who?: { text: string; ok(a: { age: number; girlUnder10: boolean; salaried: boolean }): boolean };
  watch: string;
}

const g = RATES.smallSavings.rates;
const fixed = (r: number) => () => r;
const moves = () => null;
const GOVT = "Government of India backed";
const SEBI = "SEBI regulated, not insured";
const EQUITY_TAX = "20% up to 12 months, then 12.5% above ₹1.25L a year";
const SLAB = "Taxed at slab every year";

export const ASSET_TYPES: readonly AssetType[] = [
  { id: "po-savings", name: "Post office savings account", group: "Government", rate: fixed(g.poSavings), tax: "slab", taxText: SLAB, lockYears: 0, lockText: "None", minYears: 0, risk: "Low", protection: GOVT, goals: ["emergency"], watch: "The rate is usually below inflation." },
  { id: "liquid-fund", name: "Liquid or overnight debt fund", group: "Mutual funds", rate: moves, tax: "market", taxText: "Gains taxed at slab", lockYears: 0, lockText: "None, paid in about 1 day", minYears: 0, risk: "Low", protection: SEBI, goals: ["emergency", "short"], watch: "Small dips are rare but possible, and there is no deposit insurance." },
  { id: "bank-fd", name: "Bank fixed deposit", group: "Bank", rate: (y) => typicalFdRate(y), rateNote: "Middle of the listed banks", tax: "slab", taxText: SLAB, lockYears: 0, lockText: "Till maturity; early exit costs a penalty", minYears: 0.25, risk: "Low", protection: "DICGC insured to ₹5L per bank", goals: ["short", "income"], watch: "Anything above ₹5L in one bank is not insured." },
  { id: "po-td", name: "Post office time deposit", group: "Government", rate: (y) => (y < 2 ? g.td1 : y < 3 ? g.td2 : y < 5 ? g.td3 : g.td5), tax: "slab", taxText: SLAB, lockYears: 0.5, lockText: "1, 2, 3 or 5 years; can close after 6 months at a lower rate", minYears: 1, risk: "Low", protection: GOVT, goals: ["short", "income"], watch: "Interest is paid once a year and does not compound." },
  { id: "po-rd", name: "Post office recurring deposit", group: "Government", rate: fixed(g.rd), tax: "slab", taxText: SLAB, lockYears: 3, lockText: "5 years; can close after 3", minYears: 3, risk: "Low", protection: GOVT, goals: ["short"], watch: "For monthly saving, not for a lump sum." },
  { id: "nsc", name: "National Savings Certificate", group: "Government", rate: fixed(g.nsc), tax: "slab", taxText: SLAB, lockYears: 5, lockText: "5 years", minYears: 5, risk: "Low", protection: GOVT, goals: ["growth", "child"], watch: "Tax is due on interest each year, though it is paid only at the end." },
  { id: "kvp", name: "Kisan Vikas Patra", group: "Government", rate: fixed(g.kvp), tax: "slab", taxText: SLAB, lockYears: 2.5, lockText: "115 months; can close after 2.5 years", minYears: 2.5, risk: "Low", protection: GOVT, goals: ["growth", "child"], watch: "No tax deduction, and closing early lowers the return." },
  { id: "mis", name: "Post office Monthly Income Scheme", group: "Government", rate: fixed(g.mis), tax: "slab", taxText: SLAB, lockYears: 1, lockText: "5 years; can close after 1 with a deduction", minYears: 1, risk: "Low", protection: GOVT, goals: ["income"], watch: "Limit of ₹9L alone or ₹15L jointly." },
  { id: "scss", name: "Senior Citizens Savings Scheme", group: "Government", rate: fixed(g.scss), tax: "slab", taxText: SLAB, lockYears: 1, lockText: "5 years; early exit costs up to 1.5%", minYears: 1, risk: "Low", protection: GOVT, goals: ["income", "retirement"], who: { text: "Only for people aged 60 or above (55 for some retirees)", ok: (a) => a.age >= 60 }, watch: "Limit of ₹30L. Interest is paid every quarter and taxed at slab." },
  { id: "rbi-bond", name: "RBI floating rate bond", group: "Government", rate: fixed(RATES.rbiBond.rate), rateNote: "Resets every six months", tax: "slab", taxText: SLAB, lockYears: 7, lockText: "7 years; earlier only for age 60 and above", minYears: 7, risk: "Low", protection: GOVT, goals: ["income", "retirement"], watch: "The rate can go down as well as up." },
  { id: "ppf", name: "Public Provident Fund", group: "Government", rate: fixed(g.ppf), tax: "free", taxText: "Tax-free", lockYears: 15, lockText: "15 years; part from the 7th year", minYears: 15, risk: "Low", protection: GOVT, goals: ["growth", "child", "retirement"], watch: "Limit of ₹1.5L a year. The rate is reviewed every quarter." },
  { id: "ssy", name: "Sukanya Samriddhi account", group: "Government", rate: fixed(g.ssy), tax: "free", taxText: "Tax-free", lockYears: 8, lockText: "21 years from opening; part for education at 18", minYears: 8, risk: "Low", protection: GOVT, goals: ["child"], who: { text: "Only for a girl child under 10", ok: (a) => a.girlUnder10 }, watch: "Limit of ₹1.5L a year, and the money is for her use." },
  { id: "epf", name: "EPF, with voluntary top-up", group: "Retirement", rate: fixed(RATES.epf.rate), rateNote: `Rate for ${RATES.epf.period}`, tax: "free", taxText: "Tax-free on own contributions up to ₹2.5L a year", lockYears: 10, lockText: "Till retirement, with limited withdrawals", minYears: 5, risk: "Low", protection: "Run by EPFO, a government body", goals: ["retirement"], who: { text: "Only through an employer covered by EPF", ok: (a) => a.salaried }, watch: "The rate is declared once a year and can change." },
  { id: "nps", name: "National Pension System", group: "Retirement", rate: moves, tax: "market", taxText: "60% of the final amount is tax-free", lockYears: 15, lockText: "15 years or till age 60", minYears: 10, risk: "Moderate", protection: "PFRDA regulated, not insured", goals: ["retirement"], watch: "At least 20% of a large balance must buy a pension, which is taxed." },
  { id: "debt-fund", name: "Short-term debt fund", group: "Mutual funds", rate: moves, tax: "market", taxText: "Gains taxed at slab", lockYears: 0, lockText: "None", minYears: 1, risk: "Moderate", protection: SEBI, goals: ["short"], watch: "Values dip when interest rates rise or a borrower defaults." },
  { id: "hybrid-fund", name: "Hybrid fund (shares and debt)", group: "Mutual funds", rate: moves, tax: "market", taxText: "Depends on how much is in shares", lockYears: 0, lockText: "None; exit load possible in year 1", minYears: 3, risk: "High", protection: SEBI, goals: ["growth", "child", "retirement"], watch: "Falls less than pure equity, but it still falls." },
  { id: "index-fund", name: "Large-company index fund", group: "Mutual funds", rate: moves, tax: "market", taxText: EQUITY_TAX, lockYears: 0, lockText: "None", minYears: 5, risk: "High", protection: SEBI, goals: ["growth", "child", "retirement"], watch: "Has fallen by more than half in past crashes and taken years to recover." },
  { id: "active-equity", name: "Diversified equity fund", group: "Mutual funds", rate: moves, tax: "market", taxText: EQUITY_TAX, lockYears: 0, lockText: "None; exit load possible in year 1", minYears: 5, risk: "High", protection: SEBI, goals: ["growth", "child", "retirement"], watch: "Costs more than an index fund, and the manager may lag the market." },
  { id: "small-mid", name: "Mid or small company fund", group: "Mutual funds", rate: moves, tax: "market", taxText: EQUITY_TAX, lockYears: 0, lockText: "None; exit load possible in year 1", minYears: 7, risk: "Very High", protection: SEBI, goals: ["growth"], watch: "Swings are much larger, and recovery can take many years." },
  { id: "gold", name: "Gold ETF or fund", group: "Gold and shares", rate: moves, tax: "market", taxText: "Slab at first, then 12.5%", lockYears: 0, lockText: "None", minYears: 3, risk: "Moderate", protection: SEBI, goals: ["growth"], watch: "Pays no interest, and the price can stay flat for years." },
  { id: "shares", name: "Individual shares", group: "Gold and shares", rate: moves, tax: "market", taxText: EQUITY_TAX, lockYears: 0, lockText: "None", minYears: 7, risk: "Very High", protection: SEBI, goals: ["growth"], watch: "A single company can lose all its value." },
  { id: "endowment", name: "Endowment or money-back policy", group: "Insurance", rate: moves, tax: "market", taxText: "Usually tax-free within premium limits", lockYears: 10, lockText: "Policy term; low surrender value early", minYears: 10, risk: "Low", protection: "IRDAI regulated insurer", goals: ["child", "retirement"], watch: "The return depends on the policy. The policy checker works it out from your own quote." },
  { id: "crypto", name: "Crypto tokens", group: "Crypto", rate: moves, tax: "market", taxText: "30% on gains, no set-off of losses", lockYears: 0, lockText: "None", minYears: 7, risk: "Very High", protection: "Unregulated, no insurance", goals: ["growth"], watch: "Can lose nearly all its value, with nobody to complain to." },
];

export function postTaxRate(a: AssetType, years: number, s: Settings): number | null {
  const r = a.rate(years);
  if (r === null) return null;
  return a.tax === "free" ? r : postTaxYieldPct(r, effectiveTaxPct(s.taxSlabPct, s.includeCess));
}
