/** Sums behind the everyday tools. Pure, with no prices or forecasts. */
import { irrPct } from "./mathEngine";

/* ---------- gold bill ---------- */

/** GST on shop jewellery is 3% of the whole bill, making charges included (CBIC gems and jewellery FAQ). */
export const GOLD = { gstPct: 3, hallmarkFeeInr: 75, hallmarkGstPct: 18, checkedOn: "2026-12-28" } as const;
export interface GoldBill { grams: number; carat: number; ratePerGram: number; making: number; makingIs: "percent" | "gram" | "flat"; stones: number; pieces: number; billed: number | null }
export function goldBill(b: GoldBill) {
  const gold = b.grams * b.ratePerGram;
  const making = b.makingIs === "percent" ? (gold * b.making) / 100 : b.makingIs === "gram" ? b.making * b.grams : b.making;
  const gst = ((gold + making + b.stones) * GOLD.gstPct) / 100;
  const hallmark = b.pieces * GOLD.hallmarkFeeInr * (1 + GOLD.hallmarkGstPct / 100);
  const total = gold + making + b.stones + gst + hallmark;
  // A shop that buys the piece back usually pays for the gold only.
  return { gold, making, gst, hallmark, total, extra: total - gold, extraPct: gold > 0 ? ((total - gold) / gold) * 100 : 0, pure: (b.grams * b.carat) / 24, over: b.billed === null ? null : b.billed - total };
}

/* ---------- EMI or cash ---------- */

export interface EmiOffer { cash: number; emi: number; months: number; down: number; fee: number; interestGstPct: number; bankRatePct: number }
/** `cash` is the price with every discount you would lose by taking the EMI. */
export function emiOrCash(o: EmiOffer) {
  const paid = o.down + o.fee + o.emi * o.months;
  // Banks charge GST on the interest inside a card EMI, even when the seller refunds the interest itself.
  const r = o.bankRatePct / 1200;
  const emis = o.emi * o.months;
  const principal = r > 0 ? (o.emi * (1 - (1 + r) ** -o.months)) / r : emis;
  const gst = ((emis - principal) * o.interestGstPct) / 100;
  const total = paid + gst;
  const got = o.cash - o.down - o.fee;
  const flows = [{ years: 0, amount: -got }, ...Array.from({ length: o.months }, (_, i) => ({ years: (i + 1) / 12, amount: o.emi + gst / o.months }))];
  return { total, gst, extra: total - o.cash, yearlyPct: total - o.cash < 0.5 ? 0 : got > 0 ? irrPct(flows) : null };
}

/* ---------- credit card ---------- */

export interface CardDebt { owed: number; monthlyPct: number; gstPct: number; minPct: number; minInr: number; fixed: number }
export interface CardPlan { months: number | null; interest: number; path: number[] }
function payOff(d: CardDebt, pay: (balance: number, charge: number) => number): CardPlan {
  let left = d.owed;
  let interest = 0;
  const path = [left];
  for (let m = 1; m <= 1200; m++) {
    const charge = (left * d.monthlyPct * (1 + d.gstPct / 100)) / 100;
    const p = Math.min(left + charge, pay(left + charge, charge));
    if (p <= charge + 1e-9 && left + charge > p) return { months: null, interest, path };
    interest += charge;
    left = left + charge - p;
    path.push(left);
    if (left < 1) return { months: m, interest, path };
  }
  return { months: null, interest, path };
}
/** Interest and its GST are always inside the minimum, as RBI requires that the debt does not grow. */
export const cardMinimum = (d: CardDebt) => payOff(d, (b, charge) => Math.max(d.minInr, charge + (b * d.minPct) / 100));
export const cardFixed = (d: CardDebt) => payOff(d, () => d.fixed);
export const cardYearlyPct = (d: Pick<CardDebt, "monthlyPct" | "gstPct">) => ((1 + (d.monthlyPct * (1 + d.gstPct / 100)) / 100) ** 12 - 1) * 100;

/* ---------- rent or buy ---------- */

export interface RentOrBuy { price: number; down: number; costsPct: number; loanPct: number; loanYears: number; upkeepPct: number; rent: number; rentRisePct: number; savingsPct: number; years: number }
export const emiOf = (principal: number, ratePct: number, months: number) => { const r = ratePct / 1200; return r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months); };
/**
 * Whoever pays less in a month saves the difference at savingsPct. The result is how much the home's price must rise
 * each year for buying to come out level, so no guess about home prices is needed.
 */
export function rentOrBuy(x: RentOrBuy) {
  const n = x.years * 12;
  const loan = Math.max(0, x.price - x.down);
  const emi = loan > 0 ? emiOf(loan, x.loanPct, x.loanYears * 12) : 0;
  const g = (1 + x.savingsPct / 100) ** (1 / 12) - 1;
  let owed = loan;
  let renter = x.down + (x.price * x.costsPct) / 100;
  let buyer = 0;
  let rent = x.rent;
  let rentPaid = 0;
  for (let m = 0; m < n; m++) {
    if (m > 0 && m % 12 === 0) rent *= 1 + x.rentRisePct / 100;
    const due = m < x.loanYears * 12 ? emi : 0;
    const own = due + (x.price * x.upkeepPct) / 1200;
    owed = m < x.loanYears * 12 ? owed * (1 + x.loanPct / 1200) - emi : 0;
    rentPaid += rent;
    renter = renter * (1 + g) + Math.max(0, own - rent);
    buyer = buyer * (1 + g) + Math.max(0, rent - own);
  }
  owed = Math.max(0, owed);
  // Buyer keeps the home less the loan; level when that equals what the renter has saved.
  const needed = renter - buyer + owed;
  const breakEvenPct = needed > 0 ? ((needed / x.price) ** (1 / x.years) - 1) * 100 : -100;
  return { emi, firstOwn: emi + (x.price * x.upkeepPct) / 1200, renter, buyer, owed, needed, breakEvenPct, rentPaid, homeAt: (pct: number) => x.price * (1 + pct / 100) ** x.years + buyer - owed };
}

/* ---------- can I afford this ---------- */

export function afford(o: { price: number; ready: number; spend: number; emi: number; months: number }) {
  const before = o.spend > 0 ? o.ready / o.spend : null;
  const byCash = o.spend > 0 ? Math.max(0, o.ready - o.price) / o.spend : null;
  const newSpend = o.spend + o.emi;
  const byEmi = o.emi > 0 && newSpend > 0 ? o.ready / newSpend : null;
  return { before, byCash, short: Math.max(0, o.price - o.ready), byEmi, newSpend, emiTotal: o.emi * o.months, extra: o.emi * o.months - o.price, monthsOfSpending: o.spend > 0 ? o.price / o.spend : null };
}
