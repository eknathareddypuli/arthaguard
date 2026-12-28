/** Advance tax for a salaried person's other income. Rules: Income-tax Act 2025, sections 404 to 425. */
import { effectiveTaxPct, bankAccrual, ownerOf, settingsFor } from "./mathEngine";
import type { CalendarEvent } from "./money";
import type { GainsReport } from "./sales";
import { TAX_RULES } from "./taxRules";
import type { BankHolding, Holding, IsoDate, Portfolio, Settings } from "./types";

export const INSTALMENTS = [{ md: "06-15", pct: 15 }, { md: "09-15", pct: 45 }, { md: "12-15", pct: 75 }, { md: "03-15", pct: 100 }] as const;
export const ADVANCE_TAX_FROM_INR = 10_000;
export const DEFERRAL_PCT_A_MONTH = 1;

/** A tax year runs from April to March and is named by its first calendar year. */
export const taxYearOf = (d: IsoDate) => Number(d.slice(0, 4)) - (d.slice(5) < "04-01" ? 1 : 0);
export const taxYearName = (y: number) => `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
export const dueDates = (y: number) => INSTALMENTS.map((i) => ({ date: `${i.md < "04" ? y + 1 : y}-${i.md}`, pct: i.pct }));
export function nextDueDates(today: IsoDate): { date: IsoDate; pct: number }[] {
  const y = taxYearOf(today);
  return [...dueDates(y), ...dueDates(y + 1)].filter((d) => d.date >= today).slice(0, 4);
}
export const taxEvents = (today: IsoDate): CalendarEvent[] => nextDueDates(today).map((d) => ({ id: `advance-tax-${d.date}`, date: d.date, title: `Advance tax: ${d.pct}% of the year's tax is due` }));

const TAX_FREE = new Set<BankHolding["schemeType"]>(["PPF", "SSY"]);
const PAID_OUT = new Set<BankHolding["schemeType"]>(["SCSS", "MIS", "RBI Bond", "SGB"]);
/** Interest earned from 1 April to 31 March, assuming nothing is closed early. */
export function interestInYear(h: BankHolding, year: number): number {
  if (TAX_FREE.has(h.schemeType)) return 0;
  const [from, to] = [`${year}-04-01`, `${year + 1}-04-01`];
  if (PAID_OUT.has(h.schemeType)) {
    const a = h.startDate > from ? h.startDate : from;
    const b = h.maturityDate && h.maturityDate < to ? h.maturityDate : to;
    return b > a ? (h.principal * (h.ratePct / 100) * (Date.parse(b) - Date.parse(a))) / 86_400_000 / 365 : 0;
  }
  if (h.startDate >= to || (h.maturityDate && h.maturityDate <= from)) return 0;
  const at = (d: IsoDate) => { const v = bankAccrual(h, d); return v.value - v.invested; };
  return Math.max(0, at(to) - (h.startDate >= from ? 0 : at(from)));
}

export type TaxInputs = NonNullable<Portfolio["advanceTax"]>;
export interface AdvanceTax {
  interest: { label: string; amount: number }[]; interestTotal: number;
  parts: { label: string; tax: number }[]; tax: number; afterTds: number; due: boolean;
  rows: { date: IsoDate; pct: number; total: number; left: number; past: boolean }[];
}
/** Cess is always added here, because this is money actually payable. With `sold`, What I Sold replaces the three typed gains. */
export function advanceTax(holdings: readonly Holding[], s: Settings, i: TaxInputs, today: IsoDate, sold?: GainsReport, soldBy?: (day: IsoDate) => number): AdvanceTax {
  const own = settingsFor(s, {});
  const pct = (n: number) => effectiveTaxPct(n, true) / 100;
  const deposits = holdings.filter((h): h is BankHolding => h.bucket === "bank" && ownerOf(h) === "Self").map((h) => ({ label: `${h.bankName} ${h.schemeType}`, amount: interestInYear(h, i.year), slab: h.taxSlabPct ?? own.taxSlabPct })).filter((x) => x.amount > 0);
  const interestTotal = deposits.reduce((t, x) => t + x.amount, 0);
  const parts = [
    { label: "Interest on your deposits", tax: deposits.reduce((t, x) => t + x.amount * pct(x.slab), 0) },
    { label: "Other income", tax: i.other * pct(own.taxSlabPct) },
    { label: "Dividends", tax: (i.dividends ?? 0) * pct(own.taxSlabPct) },
    ...(sold?.rows.length ? sold.parts : [
    { label: "Shares and equity funds sold within a year", tax: i.short * pct(TAX_RULES.equity.shortTermPct) },
    { label: "Shares and equity funds held longer", tax: Math.max(0, i.long - TAX_RULES.equity.annualExemptionInr) * pct(TAX_RULES.equity.longTermPct) },
    { label: "Crypto gains", tax: i.crypto * pct(TAX_RULES.crypto.gainsPct) }]),
  ];
  const tax = parts.reduce((t, x) => t + x.tax, 0);
  const afterTds = Math.max(0, tax - i.tds - (sold?.crypto.tds ?? 0));
  const due = !i.senior && afterTds >= ADVANCE_TAX_FROM_INR;
  return {
    interest: deposits, interestTotal, parts, tax, afterTds, due,
    rows: dueDates(i.year).map((d) => { const owed = sold?.rows.length && soldBy ? Math.max(0, tax - sold.tax - i.tds + soldBy(d.date)) : afterTds; const total = due ? (owed * d.pct) / 100 : 0; return { ...d, total, left: Math.max(0, total - i.paid), past: d.date < today }; }),
  };
}
