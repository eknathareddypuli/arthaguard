import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { coinSale, costOfWaiting, deductionsLeft, goldTwoWays, idleMoney, ifItFalls, levers, monthlyFor, policyChoice, stepUp } from "@/lib/calc";
import { emiOf } from "@/lib/everyday";
import { AREAS, MOST_TIPS, waysToImprove } from "@/lib/improve";
import { beforePrepaying, closeSooner, moveLoan, payInOrder, payOff, saved, shorterOrSmaller, spareMoney } from "@/lib/loans";
import { analyzePortfolio } from "@/lib/mathEngine";
import { loanFacts, prepay } from "@/lib/money";
import { createSamplePortfolio, DEFAULT_SETTINGS, fallbackPrices } from "@/lib/samplePortfolio";
import type { Loan, Portfolio } from "@/lib/types";
import { ADVICE, PREDICTION } from "./helpers/wordingRules";

const T = "2026-12-29";
const emi = emiOf(3_000_000, 9, 240);
const inr = (n: number) => `₹${Math.round(n)}`;
const home: Loan = { id: "h", kind: "Home loan", name: "Flat", outstanding: 3_000_000, asOf: T, ratePct: 9, emi };

describe("loans", () => {
  const now = payOff(3_000_000, 9, emi);
  it("agrees with the EMI formula and the older engine", () => {
    expect(now.months).toBe(240);
    expect(now.interest).toBeCloseTo(emi * 240 - 3_000_000, -1);
    expect(loanFacts(home, T).interestLeft).toBeCloseTo(now.interest, -1);
    const old = prepay(home, 2_000, 100_000, T);
    const mine = saved(now, payOff(3_000_000, 9, emi, { extra: 2_000, once: 100_000 }))!;
    expect(Math.abs(old.monthsSaved! - mine.months)).toBeLessThanOrEqual(1);
    expect(mine.interest).toBeCloseTo(old.interestSaved!, -2);
  });
  it("matches a year-end extra EMI and a rising EMI worked out separately", () => {
    const y = payOff(3_000_000, 9, emi, { yearly: emi });
    expect([y.months, Math.round(y.interest / 1000)]).toEqual([199, 2783]);
    const s = payOff(3_000_000, 9, emi, { stepPct: 5 });
    expect([s.months, Math.round(s.interest / 1000)]).toEqual([145, 2192]);
  });
  it("handles a later payment, charges, and a loan that never ends", () => {
    const soon = payOff(3_000_000, 9, emi, { once: 300_000 });
    const late = payOff(3_000_000, 9, emi, { once: 300_000, onceAfter: 60 });
    expect(late.interest).toBeGreaterThan(soon.interest);
    expect(payOff(3_000_000, 9, emi, { once: 300_000, chargePct: 2 }).charges).toBe(6_000);
    expect(payOff(3_000_000, 9, 20_000).months).toBeNull();
    expect(saved(payOff(3_000_000, 9, 20_000), now)).toBeNull();
    expect(payOff(1_000, 9, 500, { once: 50_000 })).toMatchObject({ months: 0, early: 1_000 });
    expect(now.yearly).toHaveLength(21);
  });
  it("lists the largest saving first, and uses ready money only when there is some", () => {
    const t = closeSooner(home, T, 0, inr);
    expect(t.map((x) => x.interest)).toEqual([...t.map((x) => x.interest)].sort((a, b) => b - a));
    expect(t.map((x) => x.id)).not.toContain("spare");
    expect(closeSooner(home, T, 200_000, inr).map((x) => x.id)).toContain("spare");
    expect(closeSooner({ ...home, emi: 100 }, T, 0, inr)).toEqual([]);
    expect(closeSooner({ ...home, kind: "Car loan" }, T, 0, inr).map((x) => x.id)).not.toContain("rate");
  });
  it("shows that a shorter loan saves more than a smaller EMI", () => {
    const r = shorterOrSmaller(3_000_000, 9, emi, 500_000)!;
    expect(r.shorter.interest).toBeLessThan(r.smaller.interest);
    expect(r.smaller.emi).toBeCloseTo((emi * 25) / 30, 0);
    expect(shorterOrSmaller(3_000_000, 9, emi, 9e9)!.smaller).toMatchObject({ emi: 0, months: 0, interest: 0 });
  });
  it("pays several loans in both orders", () => {
    const ls = [{ id: "a", name: "Card", owed: 100_000, ratePct: 36, emi: 5_000 }, { id: "b", name: "Phone", owed: 20_000, ratePct: 12, emi: 2_000 }, { id: "c", name: "Car", owed: 400_000, ratePct: 9, emi: 9_000 }];
    const [rate, size] = [payInOrder(ls, 5_000, "rate"), payInOrder(ls, 5_000, "size")];
    expect(rate.interest).toBeLessThan(size.interest);
    expect(size.cleared[0].name).toBe("Phone");
    expect(size.cleared[0].month).toBeLessThanOrEqual(rate.cleared.find((x) => x.name === "Phone")!.month);
    expect(rate.cleared).toHaveLength(3);
    const alone = payInOrder([{ id: "h", name: "Flat", owed: 3_000_000, ratePct: 9, emi }], 0, "rate");
    expect(alone.interest).toBeCloseTo(now.interest, -1);
  });
  it("counts the cost of moving a loan", () => {
    const r = moveLoan(3_000_000, 9, emi, 8.5, 20_000)!;
    expect(r.sameGain).toBeCloseTo(now.interest - payOff(3_000_000, 8.5, emi).interest - 20_000, 0);
    expect(r.lowerGain).toBeLessThan(r.sameGain!);
    expect(r.back).toBeGreaterThan(12);
    expect(r.back).toBeLessThan(24);
    expect(moveLoan(3_000_000, 9, emi, 8.95, 900_000)!.back).toBeNull();
  });
});

describe("calculators", () => {
  it("prices idle money after tax", () => {
    const r = idleMoney({ balance: 300_000, keep: 100_000, ratePct: 2.5, otherPct: 6.5, slabPct: 0 });
    expect([r.idle, r.now, r.other, r.lost]).toEqual([200_000, 5_000, 13_000, 8_000]);
  });
  it("steps a SIP up", () => {
    const r = stepUp({ monthly: 1_000, stepPct: 10, years: 2, growthPct: 0 });
    expect(r.flat.put).toBe(24_000);
    expect(r.up.put).toBeCloseTo(25_200, 6);
    expect(r.up.value).toBeCloseTo(25_200, 6);
  });
  it("compares keeping, stopping and surrendering", () => {
    const p = { premium: 50_000, left: 5, next: 0.5, years: 10, keepGets: 800_000, paidUp: 450_000, surrender: 200_000, growthPct: 0 };
    const r = policyChoice(p);
    expect([r.keep, r.stop, r.give, r.toPay]).toEqual([800_000, 700_000, 450_000, 250_000]);
    const at = policyChoice({ ...p, growthPct: r.earns! });
    expect(at.give).toBeCloseTo(800_000, 0);
  });
  it("shows what a fall takes, and the climb back", () => {
    expect(ifItFalls({ value: 200_000, total: 1_000_000, fallPct: 50, spend: 50_000 })).toEqual({ lost: 100_000, ofAll: 10, before: 20, months: 2, climb: 100 });
    expect(ifItFalls({ value: 1, total: 0, fallPct: 100, spend: 0 }).climb).toBeNull();
  });
  it("finds the gold price each form needs", () => {
    const i = { amount: 115_360, makingPct: 12, cutPct: 5, storage: 0, fundPct: 0.8, years: 5, risePct: 0 };
    const r = goldTwoWays(i);
    expect(r.gold).toBeCloseTo(100_000, 4);
    expect(goldTwoWays({ ...i, risePct: r.jewel.level! }).jewel.value).toBeCloseTo(i.amount, 4);
    expect(goldTwoWays({ ...i, risePct: r.fund.level }).fund.value).toBeCloseTo(i.amount, 4);
  });
  it("splits a crypto sale into cash, TDS and tax", () => {
    const r = coinSale({ quantity: 2, price: 100_000, cost: 100_000 });
    expect([r.tds, r.onDay]).toEqual([2_000, 198_000]);
    expect(r.keep).toBeCloseTo(168_800, 4);
    expect(coinSale({ quantity: 1, price: 50, cost: 100 }).tax).toBe(0);
    expect(coinSale({ quantity: 1, price: 50, cost: 100 }).later).toBe(-0.5);
  });
  it("counts deductions left", () => {
    const r = deductionsLeft({ c80: 100_000, own: 40_000, parents: 0, nps: 0, ownOver60: false, parentsOver60: true, slabPct: 30 });
    expect(r.rows.map((x) => x.left)).toEqual([50_000, 50_000, 0, 50_000]);
    expect(r.tax).toBeCloseTo(150_000 * 0.312, 4);
  });
  it("prices a year of waiting", () => {
    const r = costOfWaiting({ target: 1_200_000, have: 0, months: 120, wait: 12, growthPct: 0 });
    expect([r.now, Math.round(r.later!)]).toEqual([10_000, 11_111]);
    expect(costOfWaiting({ target: 1, have: 0, months: 12, wait: 12, growthPct: 0 }).later).toBeNull();
    const m = monthlyFor(1_000_000, 100_000, 60, 8);
    let v = 100_000; const g = 1.08 ** (1 / 12); for (let i = 0; i < 60; i++) v = (v + m) * g;
    expect(v).toBeCloseTo(1_000_000, 2);
  });
  it("ranks the retirement changes", () => {
    const r = levers({ have: 3_000_000, save: 40_000, years: 18, spend: 60_000, before: 9, after: 7 }, 6, { years: 2, morePct: 10, lessPct: 10 });
    expect(r.ways).toHaveLength(3);
    expect(r.ways[0].years).toBeGreaterThanOrEqual(r.ways[2].years);
    expect(r.ways[2].years).toBeGreaterThan(r.now.years);
  });
});

describe("ways to improve", () => {
  const sample = { ...createSamplePortfolio(T), monthlyExpenses: 60_000, cover: { life: 1_000_000, years: 10 }, retirement: { have: 3_000_000, save: 40_000, years: 18, spend: 60_000, before: 9, after: 7 } };
  const all = (p: Portfolio) => waysToImprove(p, analyzePortfolio(p, fallbackPrices(), T), T);
  it("has something to say about the sample, within the limit, with links that exist", () => {
    const t = all(sample);
    expect(AREAS.filter((x) => t[x].length > 0).length).toBeGreaterThan(5);
    for (const x of AREAS) { expect(t[x].length).toBeLessThanOrEqual(MOST_TIPS); expect(new Set(t[x].map((y) => y.id)).size).toBe(t[x].length); for (const y of t[x]) if (y.href) expect(y.href).toMatch(/^#(portfolio|sold|calc\/\w+|plan\/\w+|explore\/fundcheck\/\d+)$/); }
  });
  it("stays quiet when nothing is wrong", () => {
    const t = all({ version: 1, settings: DEFAULT_SETTINGS, holdings: [], monthlyExpenses: undefined });
    expect(AREAS.filter((x) => x !== "tax").every((x) => t[x].length === 0)).toBe(true);
  });
  it("warns before a prepayment when money is thin or another loan costs more", () => {
    const a = analyzePortfolio(sample, fallbackPrices(), T);
    const p = { ...sample, loans: [home, { ...home, id: "c", name: "Card", kind: "Credit card" as const, ratePct: 40, outstanding: 50_000 }], monthlyExpenses: 9e6 };
    expect(beforePrepaying(home, p, a, T)).toHaveLength(2);
    expect(spareMoney(p, a)).toBe(0);
    expect(spareMoney({ ...p, monthlyExpenses: undefined }, a)).toBe(0);
  });
  it("gives no advice and no forecast", () => {
    const said = AREAS.flatMap((x) => all(sample)[x].flatMap((t) => [t.title, t.detail])).concat(closeSooner(home, T, 1e5, inr).flatMap((t) => [t.title, t.detail]));
    const code = ["components/dashboard/LoanTools.tsx", "components/dashboard/Calc.tsx", "components/dashboard/Improve.tsx", "lib/loans.ts", "lib/calc.ts", "lib/improve.ts"].map((f) => readFileSync(f, "utf8")).join("\n");
    const strings = [...said, ...(code.match(/"[A-Z][^"\n]{12,}"|>[A-Z][^<>{}\n]{12,}</g) ?? []).map((s) => s.slice(1, -1)).filter((s) => s !== "Move the Loan?")];
    expect(strings.length).toBeGreaterThan(90);
    for (const s of strings) expect([s, ADVICE.some((r) => r.test(s)) || PREDICTION.some((r) => r.test(s))]).toEqual([s, false]);
  });
});
