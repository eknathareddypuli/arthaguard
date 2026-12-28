/** Retirement buckets, and what past years did to people who retired in them. Nothing here looks forward. */
import { addMonths } from "./dates";
import { loanFacts } from "./money";
import { instalments } from "./mathEngine";
import type { HoldingValuation, IsoDate, Portfolio } from "./types";

export interface BucketPlan { money: number; spend: number; first: number; second: number; g1: number; g2: number }
/** Money needed on day one so that the months from `a` to `b` are paid, with spending rising by inflation. */
const setAside = (spend: number, a: number, b: number, inflation: number, growth: number) => { let s = 0; for (let m = Math.round(a * 12); m < Math.round(b * 12); m++) s += spend * ((1 + inflation / 100) / (1 + growth / 100)) ** (m / 12); return s; };
export function bucketPlan(p: BucketPlan, inflation: number) {
  const one = setAside(p.spend, 0, p.first, inflation, p.g1);
  const two = setAside(p.spend, p.first, p.first + p.second, inflation, p.g2);
  const rest = p.money - one - two;
  // If the last part only keeps up with prices, it pays today's spending for this long.
  return { one, two, rest, restYears: rest > 0 && p.spend > 0 ? rest / (p.spend * 12) : 0, firstPct: p.money > 0 ? (one / p.money) * 100 : 0 };
}

/** Nifty 50 with dividends (total return index), change over each calendar year, in per cent. Checked 28 December 2026. */
export const SHARE_YEARS: Readonly<Record<number, number>> = {
  2000: -13.4, 2001: -15.0, 2002: 5.3, 2003: 76.6, 2004: 13.0, 2005: 38.6, 2006: 41.9, 2007: 56.8, 2008: -51.3, 2009: 77.6, 2010: 19.2, 2011: -23.8, 2012: 29.4,
  2013: 8.1, 2014: 32.9, 2015: -3.0, 2016: 4.4, 2017: 30.3, 2018: 4.6, 2019: 13.5, 2020: 16.1, 2021: 25.6, 2022: 5.7, 2023: 21.3, 2024: 10.1, 2025: 11.9,
};
export const LAST_YEAR = 2025;
export interface PastPlan { money: number; spend: number; sharesPct: number; otherPct: number; inflation: number }
/** Each January: a year's spending comes out, and the rest goes back to the same split. */
export function retiredIn(start: number, p: PastPlan, until = LAST_YEAR) {
  let [pot, spend] = [p.money, p.spend * 12];
  const points: { year: number; left: number; real: number }[] = [{ year: start, left: pot, real: pot }];
  let outIn: number | null = null;
  for (let y = start; y <= until; y++) {
    if (pot < spend) { outIn = y; points.push({ year: y + 1, left: 0, real: 0 }); break; }
    pot = (pot - spend) * (1 + (p.sharesPct * SHARE_YEARS[y] + (100 - p.sharesPct) * p.otherPct) / 10_000);
    spend *= 1 + p.inflation / 100;
    points.push({ year: y + 1, left: pot, real: pot / (1 + p.inflation / 100) ** (y + 1 - start) });
  }
  return { start, points, outIn, real: points[points.length - 1].real };
}
/** Everyone who retired from 2000 to 2016, ten years on, worst first. */
export const tenYearsOn = (p: PastPlan) => Array.from({ length: LAST_YEAR - 9 - 2000 + 1 }, (_, i) => retiredIn(2000 + i, p, 2000 + i + 9)).sort((a, b) => a.real - b.real || (a.outIn ?? 9999) - (b.outIn ?? 9999));

/* ---------- my life on one line ---------- */

export type LifeKind = "goal" | "loan" | "money" | "retire" | "stop";
export interface LifeEvent { id: string; on: IsoDate; kind: LifeKind; title: string; amount: number | null; note?: string }
export function lifeLine(p: Portfolio, values: readonly HoldingValuation[], today: IsoDate): LifeEvent[] {
  const out: LifeEvent[] = [];
  const name = (id: string) => values.find((v) => v.id === id)?.label ?? "";
  for (const g of p.goals ?? []) { const y = Math.max(0, (Date.parse(g.date) - Date.parse(today)) / 31_557_600_000); out.push({ id: `g-${g.id}`, on: g.date, kind: "goal", title: g.name, amount: g.costToday * (1 + p.settings.inflationPct / 100) ** y, note: "what it would cost by then" }); }
  for (const l of p.loans ?? []) { const f = loanFacts(l, today); if (f.endsOn) out.push({ id: `l-${l.id}`, on: f.endsOn, kind: "loan", title: `${l.name} is repaid`, amount: l.emi, note: "a month is free again" }); }
  for (const h of p.holdings) {
    if (h.bucket === "bank" && h.maturityDate) out.push({ id: `h-${h.id}`, on: h.maturityDate, kind: "money", title: `${name(h.id)} ${h.schemeType} matures`, amount: null });
    if (h.bucket === "insurance") {
      const last = addMonths(h.startDate, (h.premiumYears - 1) * 12);
      if (last < h.maturityDate) out.push({ id: `p-${h.id}`, on: last, kind: "stop", title: `Last premium for ${name(h.id)}`, amount: h.annualPremium, note: "a year is free after it" });
      out.push({ id: `h-${h.id}`, on: h.maturityDate, kind: "money", title: `${name(h.id)} matures`, amount: h.maturityAmount, note: "expected, and the life cover ends" });
    }
    if (h.bucket === "mutualFund" && h.sip?.endDate && instalments(h, today).length) out.push({ id: `s-${h.id}`, on: h.sip.endDate, kind: "stop", title: `Last SIP in ${name(h.id)}`, amount: h.sip.monthly, note: "a month is free after it" });
  }
  if (p.retirement?.years) out.push({ id: "retire", on: addMonths(today, Math.round(p.retirement.years * 12)), kind: "retire", title: "You stop working", amount: null, note: "as you entered in Retirement Check" });
  return out.filter((e) => e.on >= today).sort((a, b) => (a.on < b.on ? -1 : 1));
}
