/** Paying a loan off sooner. One month at a time, with the rate unchanged unless a plan says otherwise. */
import { emiOf } from "./everyday";
import { EMERGENCY_MONTHS, emergencyMonths, loanBalance } from "./money";
import type { IsoDate, Loan, Portfolio, PortfolioAnalysis } from "./types";

const LIMIT = 600;
export interface PayPlan {
  /** On top of every EMI. */
  extra?: number;
  /** One more payment at the end of each year. */
  yearly?: number;
  /** The EMI itself goes up by this much each year. */
  stepPct?: number;
  once?: number; /** Months from now. */ onceAfter?: number;
  /** Lender's charge on money paid early. */
  chargePct?: number;
}
export interface Paid { /** null when it is not repaid within 50 years. */ months: number | null; interest: number; charges: number; early: number; /** Owed now and at the end of each year. */ yearly: number[] }
export function payOff(owed: number, ratePct: number, emi: number, p: PayPlan = {}): Paid {
  const r = ratePct / 1200;
  let [left, due, interest, early] = [owed, emi, 0, 0];
  const yearly = [owed];
  const ahead = (amount: number) => { const x = Math.min(left, Math.max(0, amount)); left -= x; early += x; };
  if (p.once && !p.onceAfter) ahead(p.once);
  let n = 0;
  while (left > 0.5 && n < LIMIT) {
    n++;
    const i = left * r;
    interest += i;
    left = Math.max(0, left + i - due);
    ahead(p.extra ?? 0);
    if (p.once && p.onceAfter === n) ahead(p.once);
    if (n % 12 === 0) { ahead(p.yearly ?? 0); due *= 1 + (p.stepPct ?? 0) / 100; yearly.push(left); }
  }
  if (n % 12) yearly.push(left);
  return { months: left > 0.5 ? null : n, interest, charges: (early * (p.chargePct ?? 0)) / 100, early, yearly };
}
/** null when either path never ends. */
export const saved = (now: Paid, then: Paid) => (now.months === null || then.months === null ? null : { months: now.months - then.months, interest: now.interest - then.interest - then.charges });

export interface LoanTip { id: string; title: string; detail: string; months: number; interest: number }
/** Ways to end a loan sooner, largest saving first. Money above six months of spending is used only when spending is known. */
export function closeSooner(l: Loan, today: IsoDate, spare: number, inr: (n: number) => string): LoanTip[] {
  const owed = loanBalance(l, today);
  const now = payOff(owed, l.ratePct, l.emi);
  if (owed <= 0 || now.months === null || l.emi <= 0) return [];
  const step = l.emi >= 10_000 ? 1000 : 500;
  const up = Math.ceil((l.emi * 1.02) / step) * step;
  const lump = Math.min(spare, owed);
  const ways: [string, string, string, Paid][] = [
    ["yearly", "One extra EMI a year", `${inr(l.emi)} more, once a year. A bonus or a refund often covers it.`, payOff(owed, l.ratePct, l.emi, { yearly: l.emi })],
    ["step", "The EMI goes up 5% a year", `${inr(l.emi * 0.05)} more a month from next year, and so on, as income rises.`, payOff(owed, l.ratePct, l.emi, { stepPct: 5 })],
    ["round", `The EMI rounded up to ${inr(up)}`, `${inr(up - l.emi)} more a month.`, payOff(owed, l.ratePct, up)],
    ...(lump >= 10_000 ? [["spare", `${inr(lump)} paid now`, `That is your ready money above ${EMERGENCY_MONTHS.usual} months of spending.`, payOff(owed, l.ratePct, l.emi, { once: lump })] as [string, string, string, Paid]] : []),
    ...(l.kind === "Home loan" ? [["rate", "A rate half a point lower, same EMI", "Lenders can cut their margin for a better credit score. It costs nothing to ask.", payOff(owed, l.ratePct - 0.5, l.emi)] as [string, string, string, Paid]] : []),
  ];
  return ways.flatMap(([id, title, detail, then]) => { const s = saved(now, then); return s && s.months > 0 ? [{ id, title, detail, ...s }] : []; }).sort((a, b) => b.interest - a.interest);
}
/** Ready money beyond the usual cushion. Zero when monthly spending is not known. */
export const spareMoney = (p: Portfolio, a: PortfolioAnalysis) => (p.monthlyExpenses ? Math.max(0, Math.floor(((a.metrics.totalValueInr * a.metrics.liquidEmergencyPct) / 100 - EMERGENCY_MONTHS.usual * p.monthlyExpenses) / 1000) * 1000) : 0);
/** What to look at before paying a loan early. */
export function beforePrepaying(l: Loan, p: Portfolio, a: PortfolioAnalysis, today: IsoDate): string[] {
  const out: string[] = [];
  if (!p.monthlyExpenses) out.push("Your monthly spending is not entered, so the site cannot tell whether your emergency money is enough.");
  else { const m = emergencyMonths(a, p.monthlyExpenses); if (m < EMERGENCY_MONTHS.thin) out.push(`Your ready money lasts ${m.toFixed(1)} months. Money paid into a loan cannot be taken back for an emergency.`); }
  const dearer = (p.loans ?? []).filter((x) => x.id !== l.id && x.ratePct > l.ratePct && loanBalance(x, today) > 0).sort((x, y) => y.ratePct - x.ratePct)[0];
  if (dearer) out.push(`${dearer.name} costs ${dearer.ratePct}% against ${l.ratePct}% here, so the same rupees save more there.`);
  return out;
}

/** After a part payment: keep the EMI and end sooner, or keep the end date and pay less. */
export function shorterOrSmaller(owed: number, ratePct: number, emi: number, part: number) {
  const now = payOff(owed, ratePct, emi);
  if (now.months === null) return null;
  const left = Math.max(0, owed - part);
  const small = left > 0 ? emiOf(left, ratePct, now.months) : 0;
  return { now, shorter: payOff(left, ratePct, emi), smaller: { emi: small, months: left > 0 ? now.months : 0, interest: Math.max(0, small * now.months - left) } };
}

export interface Order { months: number | null; interest: number; cleared: { id: string; name: string; month: number }[] }
/** The same total goes out every month. What a finished loan frees up goes to the next one. */
export function payInOrder(loans: readonly { id: string; name: string; owed: number; ratePct: number; emi: number }[], extra: number, by: "rate" | "size"): Order {
  const xs = loans.map((l) => ({ ...l })).sort((a, b) => (by === "rate" ? b.ratePct - a.ratePct || a.owed - b.owed : a.owed - b.owed || b.ratePct - a.ratePct));
  const budget = loans.reduce((s, l) => s + l.emi, 0) + extra;
  const cleared: Order["cleared"] = [];
  let interest = 0;
  let n = 0;
  while (xs.some((x) => x.owed > 0.5) && n < LIMIT) {
    n++;
    let money = budget;
    for (const x of xs) { const i = (x.owed * x.ratePct) / 1200; interest += i; x.owed += i; }
    for (const x of xs) { const pay = Math.min(x.owed, x.emi); x.owed -= pay; money -= pay; }
    for (const x of xs) { const pay = Math.min(x.owed, money); x.owed -= pay; money -= pay; }
    for (const x of xs) if (x.owed <= 0.5 && !cleared.some((c) => c.id === x.id)) { x.owed = 0; cleared.push({ id: x.id, name: x.name, month: n }); }
  }
  return { months: xs.some((x) => x.owed > 0.5) ? null : n, interest, cleared };
}

/** A new lender at a lower rate, with every cost of getting there. */
export function moveLoan(owed: number, ratePct: number, emi: number, newRate: number, fees: number) {
  const stay = payOff(owed, ratePct, emi);
  if (stay.months === null) return null;
  const same = payOff(owed, newRate, emi);
  const lower = emiOf(owed, newRate, stay.months);
  // The month in which the interest saved so far first covers the costs.
  let [a, b, gain, back] = [owed, owed, 0, null as number | null];
  for (let n = 1; n <= stay.months && back === null; n++) {
    const [i, j] = [(a * ratePct) / 1200, (b * newRate) / 1200];
    gain += i - j; a = Math.max(0, a + i - emi); b = Math.max(0, b + j - emi);
    if (gain >= fees) back = n;
  }
  return { stay, same, sameGain: same.months === null ? null : stay.interest - same.interest - fees, lowerEmi: lower, lowerGain: stay.interest - (lower * stay.months - owed) - fees, back };
}

export const RBI_LOAN_RULES = [
  { text: "On a floating-rate loan taken by a person for anything but business, a lender may not charge for early payment. It does not matter where the money comes from.", note: "Loans given or renewed from 1 January 2026. Floating-rate home loans had this earlier too.", href: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12878" },
  { text: "When a floating rate is reset, the lender has to offer a choice: a higher EMI, more months, or some of both. Part or full payment is allowed at any time.", note: "", href: "https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=12529" },
  { text: "Every quarter, the lender has to give a statement with the principal and interest paid so far, the EMI, the EMIs left and the yearly rate.", note: "", href: "https://rbi.org.in/scripts/FAQView.aspx?Id=170" },
] as const;
export const LENDER_QUESTIONS = [
  "What is my rate today, and how is it split between the benchmark and your margin?",
  "Do new customers get a lower margin than mine? What does it take to get it, and what is the fee?",
  "If I pay extra, will the EMI stay the same and the months fall? Will you confirm that in writing?",
  "Is there a smallest amount, or a limit on how often I can pay extra?",
  "Is there any charge? On a fixed rate, where is it written in my agreement?",
  "On which day does an extra payment start to lower the interest?",
] as const;
export function lenderLetter(l: { name: string; ratePct: number; floating: boolean; date: string }): string {
  return [
    `Date: ${l.date}`, "", "To,", "The Branch Manager / Loan Servicing Team", "[Name of lender]", "",
    `Subject: Request about my ${l.name}, account [write the number yourself]`, "", "Dear Sir or Madam,", "",
    `My loan carries a ${l.floating ? "floating" : "fixed"} rate of ${l.ratePct}% a year. I would be grateful for a written reply to these points:`, "",
    ...(l.floating ? ["1. The benchmark, the margin over it, and the date of the next reset.", "2. Whether my margin can be lowered in view of my repayment record and credit score, and any fee for this."] : ["1. The date until which the rate is fixed, and what applies after it.", "2. The charge for part or full payment, with the clause in my agreement."]),
    "3. The steps to make a part payment. I ask that the EMI be kept the same and the number of months be reduced.",
    ...(l.floating ? ["4. Confirmation that no charge applies to early payment, under the Reserve Bank of India (Pre-payment Charges on Loans) Directions, 2025, or the earlier rules for my loan."] : ["4. Whether the loan can be changed to a floating rate, and the cost."]),
    "5. A current statement with the principal and interest paid so far, the EMI, the EMIs left and the yearly rate.", "",
    "Thank you for your help.", "", "Yours faithfully,", "[Your name]",
  ].join("\n");
}
