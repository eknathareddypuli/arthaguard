/** The ten small calculators. Growth rates are always the visitor's own. */
import { GOLD } from "./everyday";
import { effectiveTaxPct, irrPct, type CashFlow } from "./mathEngine";
import { REGIME } from "./regime";
import { retirement } from "./money";
import { TAX_RULES } from "./taxRules";
import type { Portfolio } from "./types";

/** Yearly cost, after tax, of money left at a low rate. */
export function idleMoney(i: { balance: number; keep: number; ratePct: number; otherPct: number; slabPct: number }) {
  const idle = Math.max(0, i.balance - i.keep);
  const net = (pct: number) => (idle * pct * (1 - effectiveTaxPct(i.slabPct, true) / 100)) / 100;
  return { idle, now: net(i.ratePct), other: net(i.otherPct), lost: net(i.otherPct) - net(i.ratePct) };
}

export function stepUp(i: { monthly: number; stepPct: number; years: number; growthPct: number }) {
  const r = (1 + i.growthPct / 100) ** (1 / 12) - 1;
  const run = (step: number) => { let [v, put, m] = [0, 0, i.monthly]; for (let n = 0; n < i.years * 12; n++) { if (n && n % 12 === 0) m *= 1 + step / 100; v = (v + m) * (1 + r); put += m; } return { value: v, put, last: m }; };
  return { flat: run(0), up: run(i.stepPct) };
}

export interface PolicyChoice { premium: number; left: number; /** Years until the next premium. */ next: number; years: number; keepGets: number; paidUp: number; surrender: number; growthPct: number }
/** All three measured on the maturity date. `earns` needs no guess: it is the yearly return on what keeping costs from today. */
export function policyChoice(p: PolicyChoice) {
  const g = 1 + p.growthPct / 100;
  const dues = Array.from({ length: p.left }, (_, i) => p.next + i).filter((t) => t <= p.years);
  const savedPremiums = dues.reduce((s, t) => s + p.premium * g ** (p.years - t), 0);
  const flows: CashFlow[] = [{ years: 0, amount: -p.surrender }, ...dues.map((years) => ({ years, amount: -p.premium })), { years: p.years, amount: p.keepGets }];
  return { keep: p.keepGets, stop: p.paidUp + savedPremiums, give: p.surrender * g ** p.years + savedPremiums, toPay: dues.length * p.premium, earns: p.surrender > 0 || dues.length ? irrPct(flows) : null };
}

export function ifItFalls(i: { value: number; total: number; fallPct: number; spend: number }) {
  const lost = (i.value * i.fallPct) / 100;
  return { lost, ofAll: i.total > 0 ? (lost / i.total) * 100 : 0, before: i.total > 0 ? (i.value / i.total) * 100 : 0, months: i.spend > 0 ? lost / i.spend : null, climb: i.fallPct < 100 ? 100 / (1 - i.fallPct / 100) - 100 : null };
}

/** The same rupees in jewellery and in a gold fund. `level` is the rise in the gold price at which each is back to what was paid. */
export function goldTwoWays(i: { amount: number; makingPct: number; cutPct: number; storage: number; fundPct: number; years: number; risePct: number }) {
  const gold = i.amount / (1 + i.makingPct / 100) / (1 + GOLD.gstPct / 100);
  const up = 1 + i.risePct / 100;
  const kept = 1 - i.cutPct / 100;
  const shrink = (1 - i.fundPct / 100) ** i.years;
  const stored = i.storage * i.years;
  return {
    gold, gone: i.amount - gold,
    jewel: { value: gold * up * kept - stored, level: kept > 0 ? ((i.amount + stored) / (gold * kept) - 1) * 100 : null },
    fund: { value: i.amount * up * shrink, level: (1 / shrink - 1) * 100 },
  };
}

export function coinSale(i: { quantity: number; price: number; cost: number }) {
  const sale = i.quantity * i.price;
  const gain = sale - i.cost;
  const tax = (Math.max(0, gain) * effectiveTaxPct(TAX_RULES.crypto.gainsPct, true)) / 100;
  const tds = (sale * TAX_RULES.crypto.tdsPct) / 100;
  // TDS counts towards the tax. If it is more than the tax, the rest comes back with the return.
  return { sale, gain, tax, tds, onDay: sale - tds, later: tax - tds, keep: sale - tax };
}

export const HEALTH_LIMIT = { under60: 25_000, over60: 50_000 } as const;
export function deductionsLeft(i: { c80: number; own: number; parents: number; nps: number; ownOver60: boolean; parentsOver60: boolean; slabPct: number }) {
  const L = REGIME.old.limits;
  const row = (name: string, used: number, limit: number) => ({ name, used: Math.min(used, limit), limit, left: Math.max(0, limit - used) });
  const rows = [
    row("PF, PPF, ELSS, life premiums, school fees (once 80C)", i.c80, L.c80),
    row("Your own extra NPS", i.nps, L.nps),
    row("Health insurance, you and your family (once 80D)", i.own, i.ownOver60 ? HEALTH_LIMIT.over60 : HEALTH_LIMIT.under60),
    row("Health insurance, your parents", i.parents, i.parentsOver60 ? HEALTH_LIMIT.over60 : HEALTH_LIMIT.under60),
  ];
  const left = rows.reduce((s, r) => s + r.left, 0);
  return { rows, left, tax: (left * effectiveTaxPct(i.slabPct, true)) / 100 };
}

/** Saving each month that reaches `target` on the day it is needed. */
export function monthlyFor(target: number, have: number, months: number, growthPct: number): number {
  if (months <= 0) return Infinity;
  const r = (1 + growthPct / 100) ** (1 / 12) - 1;
  const grown = have * (1 + r) ** months;
  const factor = r === 0 ? months : (((1 + r) ** months - 1) / r) * (1 + r);
  return Math.max(0, target - grown) / factor;
}
export function costOfWaiting(i: { target: number; have: number; months: number; wait: number; growthPct: number }) {
  const r = (1 + i.growthPct / 100) ** (1 / 12) - 1;
  const now = monthlyFor(i.target, i.have, i.months, i.growthPct);
  const later = i.months > i.wait ? monthlyFor(i.target, i.have * (1 + r) ** i.wait, i.months - i.wait, i.growthPct) : null;
  return { now, later, putNow: now * i.months, putLater: later === null ? null : later * (i.months - i.wait) };
}

type Retire = NonNullable<Portfolio["retirement"]>;
export function levers(r: Retire, inflationPct: number, size: { years: number; morePct: number; lessPct: number }) {
  const lasts = (x: Retire) => { const y = retirement(x, inflationPct); return { years: y.lastsYears, capped: y.capped }; };
  return {
    now: lasts(r),
    ways: [
      { id: "later", name: `Stop working ${size.years} year${size.years === 1 ? "" : "s"} later`, ...lasts({ ...r, years: r.years + size.years }) },
      { id: "more", name: `Save ${size.morePct}% more each month`, ...lasts({ ...r, save: r.save * (1 + size.morePct / 100) }) },
      { id: "less", name: `Spend ${size.lessPct}% less after that`, ...lasts({ ...r, spend: r.spend * (1 - size.lessPct / 100) }) },
    ].sort((a, b) => b.years - a.years),
  };
}
