import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { advanceTax, type TaxInputs } from "@/lib/advanceTax";
import { breakFd, ladder } from "@/lib/deposits";
import { analyzePortfolio } from "@/lib/mathEngine";
import { drift, mixNow } from "@/lib/mix";
import { changeBetween, linkedGoals, loanBalance, loanInterestInYear, pctTaken } from "@/lib/money";
import { regimes, type RegimeInput } from "@/lib/regime";
import { bucketPlan, lifeLine, retiredIn, SHARE_YEARS, tenYearsOn } from "@/lib/retire";
import { cryptoCsv, exemptionUsed, gainsCsv, gainsReport, saleClass, sellFrom, takenGains } from "@/lib/sales";
import { createSamplePortfolio, DEFAULT_SETTINGS, fallbackPrices } from "@/lib/samplePortfolio";
import type { CryptoHolding, Loan, MutualFundHolding, Portfolio, Sale } from "@/lib/types";
import { HEALTH, judge, roomCut } from "@/lib/health";
import { compareFunds } from "@/lib/statement";
import { portfolioSchema } from "@/lib/validation";
import { ADVICE, PREDICTION } from "./helpers/wordingRules";

const T = "2026-12-28";
let k = 0;
const newId = () => `n${k++}`;
const sale = (o: Partial<Sale>): Sale => ({ id: newId(), kind: "Shares or equity fund", name: "X", on: "2026-10-01", boughtOn: "2024-01-01", cost: 0, proceeds: 0, ...o });
const rep = (s: Sale[], o = {}) => gainsReport(s, { year: 2026, slabPct: 30, ...o });

describe("what I sold", () => {
  it("knows long from short to the day", () => {
    const c = (kind: Sale["kind"], boughtOn: string, on: string) => saleClass({ kind, boughtOn, on });
    expect(c("Shares or equity fund", "2025-10-01", "2026-10-01")).toBe("equityShort");
    expect(c("Shares or equity fund", "2025-10-01", "2026-10-02")).toBe("equityLong");
    expect(c("Debt fund", "2023-04-01", "2026-12-01")).toBe("slab");
    expect(c("Debt fund", "2023-03-31", "2026-12-01")).toBe("otherLong");
    expect(c("Hybrid fund", "2025-01-01", "2026-12-01")).toBe("slab");
    expect(c("Gold jewellery or coins", "2024-01-01", "2026-12-01")).toBe("otherLong");
    expect(c("Gold fund, gold ETF or SGB", "2025-06-01", "2026-12-01")).toBe("otherLong");
    expect(c("Crypto", "2015-01-01", "2026-12-01")).toBe("crypto");
  });
  it("uses the tax-free amount, then 12.5% with cess", () => {
    const r = rep([sale({ cost: 100_000, proceeds: 325_000 })]);
    expect(r.exemptUsed).toBe(125_000);
    expect(r.tax).toBeCloseTo(100_000 * 0.13, 4);
    expect(rep([sale({ cost: 0, proceeds: 40_000 })]).exemptLeft).toBe(85_000);
  });
  it("sets a long loss off against long gains only", () => {
    const r = rep([sale({ cost: 100_000, proceeds: 40_000 }), sale({ boughtOn: "2026-08-01", cost: 0, proceeds: 50_000 })]);
    expect(r.left.equityShort).toBe(50_000);
    expect(r.carryLong).toBe(60_000);
    expect(r.tax).toBeCloseTo(50_000 * 0.208, 4);
  });
  it("sets a short loss off against the highest tax first, then long gains", () => {
    const rows = [sale({ boughtOn: "2026-08-01", cost: 100_000, proceeds: 0 }), sale({ kind: "Debt fund", boughtOn: "2025-01-01", cost: 0, proceeds: 60_000 }), sale({ kind: "Gold jewellery or coins", boughtOn: "2020-01-01", cost: 0, proceeds: 70_000 })];
    const r = rep(rows);
    expect(r.left).toEqual({ equityShort: 0, slab: 0, otherLong: 30_000, equityLong: 0 });
    expect(r.carryShort).toBe(0);
    expect(rep(rows, { oldShort: 50_000 }).carryShort).toBe(20_000);
  });
  it("never sets a crypto loss off, and adds the TDS", () => {
    const r = rep([sale({ kind: "Crypto", cost: 100, proceeds: 1_100, tds: 11 }), sale({ kind: "Crypto", cost: 5_000, proceeds: 1_000, tds: 10 })]);
    expect(r.crypto).toEqual({ gains: 1_000, losses: 4_000, tds: 21 });
    expect(r.tax).toBeCloseTo(312, 6);
    expect(cryptoCsv(r).split("\r\n")[2]).toMatch(/,0,10$/);
  });
  it("keeps years and people apart, and fills the periods of a return", () => {
    const rows = [sale({ on: "2026-03-31", proceeds: 9 }), sale({ on: "2026-04-01", proceeds: 1 }), sale({ on: "2026-06-16", proceeds: 2 }), sale({ on: "2027-03-31", proceeds: 4 }), sale({ owner: "Spouse", proceeds: 50 })];
    const r = rep(rows);
    expect(r.rows).toHaveLength(3);
    expect(r.periods.map((p) => p.net.equityLong)).toEqual([1, 2, 0, 0, 4]);
    expect(r.periods[1].from).toBe("2026-06-16");
    expect(exemptionUsed(rows, "Spouse", T)).toBe(50);
  });
  it("cannot be tricked into running a formula in a spreadsheet", () => expect(gainsCsv(rep([sale({ name: "=HYPERLINK(1)" })]))).toContain("'=HYPERLINK(1)"));
  it("sells the oldest units of a fund first, and keeps the rest exact", () => {
    const h: MutualFundHolding = { id: "f", bucket: "mutualFund", schemeName: "F", amfiCode: null, category: "Large Cap", invested: 30_000, currentValue: 60_000, units: 300, purchaseDate: "2023-01-01", lots: [{ date: "2023-01-01", units: 100, cost: 5_000 }, { date: "2025-06-01", units: 100, cost: 10_000 }, { date: "2026-10-01", units: 100, cost: 15_000 }] };
    const { sales, rest } = sellFrom(h, { value: 60_000, invested: 30_000, label: "F" }, { on: T, share: 250 / 300, proceeds: 50_000 }, T, newId);
    expect(sales.map((s) => [saleClass(s), s.lots, Math.round(s.cost), Math.round(s.proceeds)])).toEqual([["equityLong", 2, 15_000, 40_000], ["equityShort", undefined, 7_500, 10_000]]);
    const left = rest as MutualFundHolding;
    expect(left.units).toBeCloseTo(50, 6);
    expect(left.invested).toBeCloseTo(7_500, 6);
    expect(left.lots).toHaveLength(1);
    expect(left.purchaseDate).toBe("2026-10-01");
    expect(sellFrom(h, { value: 60_000, invested: 30_000, label: "F" }, { on: T, share: 1, proceeds: 1 }, T, newId).rest).toBeNull();
  });
  it("splits a SIP by age, and the result is a valid holding", () => {
    const h: MutualFundHolding = { id: "f", bucket: "mutualFund", schemeName: "F", amfiCode: null, category: "Flexi Cap", invested: 240_000, currentValue: 300_000, units: null, purchaseDate: "2025-01-05", sip: { monthly: 10_000, endDate: null, countedTo: T } };
    const r = sellFrom(h, { value: 300_000, invested: 240_000, label: "F" }, { on: T, share: 0.8, proceeds: 240_000 }, T, newId);
    expect(r.sales).toHaveLength(2);
    expect(r.sales.reduce((s, x) => s + x.proceeds, 0)).toBeCloseTo(240_000, 4);
    expect(r.sales.reduce((s, x) => s + x.cost, 0) + (r.rest as MutualFundHolding).invested).toBeCloseTo(240_000, 4);
    expect(portfolioSchema.safeParse({ version: 1, settings: DEFAULT_SETTINGS, holdings: [r.rest], sales: r.sales }).success).toBe(true);
  });
  it("shares TDS out on crypto and scales what is left", () => {
    const h: CryptoHolding = { id: "c", bucket: "crypto", symbol: "BTC", coinId: null, quantity: 2, buyPrice: 100, buyCurrency: "INR", venue: "Indian exchange", purchaseDate: "2025-01-01" };
    const r = sellFrom(h, { value: 600, invested: 200, label: "BTC" }, { on: T, share: 0.25, proceeds: 150, tds: 1.5 }, T, newId);
    expect([r.sales[0].cost, r.sales[0].tds, (r.rest as CryptoHolding).quantity]).toEqual([50, 1.5, 1.5]);
  });
  it("counts profit taken as growth, not as a fall in prices", () => {
    const s = sale({ cost: 100, proceeds: 160, tookOff: { bucket: "mutualFund", on: "2026-12-10" } });
    const snap = (on: string, value: number, invested: number) => ({ month: on.slice(0, 7), on, value, invested, owed: 0, buckets: [{ bucket: "mutualFund" as const, value, invested }] });
    const c = changeBetween(snap("2026-11-20", 160, 100), snap("2026-12-20", 0, 0), takenGains([s], "2026-11-20", "2026-12-20"));
    expect([c.value, c.added, c.growth, c.buckets[0].growth]).toEqual([-160, -160, 0, 0]);
    expect(takenGains([s], "2026-12-10", "2026-12-20")).toEqual({});
  });
  it("feeds the advance tax planner, and the tax shown on each holding", () => {
    const none: TaxInputs = { year: 2026, short: 999_999, long: 999_999, crypto: 999_999, other: 0, tds: 0, paid: 0, senior: false, dividends: 10_000 };
    const r = rep([sale({ kind: "Crypto", proceeds: 100_000, tds: 1_000 })]);
    const a = advanceTax([], DEFAULT_SETTINGS, none, T, r);
    expect(a.tax).toBeCloseTo(31_200 + (10_000 * DEFAULT_SETTINGS.taxSlabPct * 1.04) / 100, 4);
    expect(a.tax - a.afterTds).toBeCloseTo(1_000, 6);
    const late = sale({ kind: "Crypto", proceeds: 100_000, on: "2026-12-20" });
    const rows = advanceTax([], DEFAULT_SETTINGS, { ...none, dividends: 0 }, T, rep([late]), (d) => (d >= late.on ? 31_200 : 0)).rows;
    expect(rows.map((x) => Math.round(x.total))).toEqual([0, 0, 0, 31_200]);
    const h: MutualFundHolding = { id: "f", bucket: "mutualFund", schemeName: "F", amfiCode: null, category: "Large Cap", invested: 100_000, currentValue: 200_000, units: null, purchaseDate: "2020-01-01" };
    const p: Portfolio = { version: 1, settings: { ...DEFAULT_SETTINGS, includeCess: false }, holdings: [h] };
    expect(analyzePortfolio(p, fallbackPrices(), T).holdings[0].taxIfRealised).toBe(0);
    expect(analyzePortfolio({ ...p, sales: [sale({ proceeds: 125_000 })] }, fallbackPrices(), T).holdings[0].taxIfRealised).toBeCloseTo(12_500, 4);
  });
});

describe("old or new regime", () => {
  const i = (o: Partial<RegimeInput>): RegimeInput => ({ salary: 0, other: 0, age: "under60", hra: 0, c80: 0, health: 0, homeInterest: 0, nps: 0, more: 0, employerNps: 0, ...o });
  it("matches known results", () => {
    expect(regimes(i({ salary: 1_275_000 })).new.total).toBe(0);
    expect(regimes(i({ salary: 1_285_000 })).new.total).toBeCloseTo(10_400, 4); // marginal relief: ₹10,000 plus cess
    expect(regimes(i({ salary: 2_475_000 })).new.total).toBeCloseTo(300_000 * 1.04, 4);
    expect(regimes(i({ salary: 550_000 })).old.total).toBe(0);
    expect(regimes(i({ salary: 1_050_000 })).old.total).toBeCloseTo(112_500 * 1.04, 4);
    expect(regimes(i({ other: 1_000_000, age: "80up" })).old.total).toBeCloseTo(104_000, 4);
    expect(regimes(i({ other: 1_000_000, age: "60to79" })).old.total).toBeCloseTo(110_000 * 1.04, 4);
  });
  it("caps deductions and never lets the surcharge cost more than the income above a line", () => {
    expect(regimes(i({ salary: 2_000_000, c80: 900_000, homeInterest: 900_000, nps: 900_000 })).claimed).toBe(400_000);
    const at = (n: number) => regimes(i({ other: n })).new;
    expect(at(5_010_000).tax + at(5_010_000).surcharge - at(5_000_000).tax).toBeCloseTo(10_000, 2);
    expect(at(6_000_000).surcharge).toBeCloseTo(at(6_000_000).tax * 0.1, 2);
    expect(at(10_010_000).total).toBeGreaterThan(at(10_000_000).total);
  });
  it("finds the deductions at which the two are level", () => {
    const r = regimes(i({ salary: 2_000_000 }));
    expect(Math.abs(regimes(i({ salary: 2_000_000, more: r.needed! })).gap)).toBeLessThan(1);
    expect(regimes(i({ salary: 1_000_000 })).needed).toBeNull();
  });
});

describe("deposits", () => {
  it("builds a ladder", () => {
    const r = ladder({ amount: 500_000, rungs: 5, gapMonths: 12, y1: 6.5, y3: 7, y5: 6.5, slabPct: 30, start: T });
    expect(r.rows.map((x) => x.rate)).toEqual([6.5, 6.75, 7, 6.75, 6.5]);
    expect(r.rows[1].on).toBe("2028-12-28");
    expect(r.rows[0].value).toBeCloseTo(100_000 * (1 + 0.065 / 4) ** 4, 4);
  });
  it("compares breaking with staying on one date", () => {
    const b = { amount: 100_000, ratePct: 6, start: "2025-12-28", maturity: "2028-12-28", heldRatePct: 6, penaltyPct: 1, newRatePct: 8, slabPct: 0 };
    const r = breakFd(b, T);
    expect(r.paid).toBe(5);
    expect(r.gap).toBeGreaterThan(0);
    expect(breakFd({ ...b, newRatePct: r.evenRate! }, T).gap).toBeCloseTo(0, 2);
    expect(breakFd({ ...b, heldRatePct: 5 }, T).paid).toBe(4);
  });
});

describe("planning", () => {
  const p = createSamplePortfolio(T);
  const a = analyzePortfolio(p, fallbackPrices(), T);
  it("adds the mix up to everything owned", () => {
    const m = mixNow(p.holdings, a.holdings);
    expect(m.total).toBeCloseTo(a.metrics.totalValueInr, 2);
    expect(Object.values(m.pct).reduce((s, x) => s + x, 0)).toBeCloseTo(100, 6);
  });
  it("works out the fresh money that restores a target", () => {
    const m = { by: { shares: 60, debt: 40, gold: 0, crypto: 0 }, total: 100, pct: { shares: 60, debt: 40, gold: 0, crypto: 0 }, guessed: false };
    expect(drift(m, { shares: 50, debt: 50, gold: 0, crypto: 0 }).fresh).toBeCloseTo(20, 6);
    expect(drift(m, { shares: 50, debt: 50, gold: 0, crypto: 0 }).off).toHaveLength(2);
    expect(drift(m, { shares: 0, debt: 100, gold: 0, crypto: 0 }).fresh).toBeNull();
  });
  it("counts linked holdings at today's value", () => {
    const g = { id: "g", name: "Fees", date: "2030-01-01", costToday: 1, saved: 1_000, links: [{ id: p.holdings[0].id, pct: 50 }, { id: "gone", pct: 100 }] };
    expect(linkedGoals([g], a)[0].saved).toBeCloseTo(1_000 + a.holdings[0].value / 2, 4);
    expect(pctTaken([g], p.holdings[0].id)).toBe(50);
    expect(pctTaken([g], p.holdings[0].id, "g")).toBe(0);
  });
  it("works loan interest back for the year", () => {
    const l: Loan = { id: "l", kind: "Home loan", name: "Flat", outstanding: 3_000_000, asOf: "2026-04-01", ratePct: 9, emi: 40_000 };
    const later = { ...l, outstanding: loanBalance(l, "2026-12-01"), asOf: "2026-12-01" };
    expect(loanInterestInYear(later, 2026)).toBeCloseTo(loanInterestInYear(l, 2026), 2);
    expect(loanInterestInYear(l, 2026)).toBeGreaterThan(255_000);
  });
});

describe("retirement", () => {
  it("sizes the buckets", () => {
    const r = bucketPlan({ money: 1e7, spend: 50_000, first: 2, second: 3, g1: 6, g2: 6 }, 6);
    expect(r.one).toBeCloseTo(1_200_000, 2);
    expect(r.two).toBeCloseTo(1_800_000, 2);
    expect(r.restYears).toBeCloseTo(7e6 / 6e5, 6);
  });
  it("replays real years, and has all of them", () => {
    expect(Object.keys(SHARE_YEARS)).toHaveLength(26);
    const p = { money: 1e7, spend: 40_000, sharesPct: 60, otherPct: 7, inflation: 6 };
    const one = retiredIn(2008, p, 2008);
    expect(one.points[1].left).toBeCloseTo((1e7 - 480_000) * (1 + 0.6 * -0.513 + 0.4 * 0.07), 2);
    const all = tenYearsOn(p);
    expect(all).toHaveLength(17);
    expect(all[0].real).toBeLessThan(all[16].real);
    expect(retiredIn(2000, { ...p, spend: 200_000 }).outIn).toBeLessThan(2008);
  });
  it("puts a life on one line, in order", () => {
    const p = { ...createSamplePortfolio(T), retirement: { have: 1, save: 0, years: 20, spend: 1, before: 0, after: 0 } };
    const e = lifeLine(p, analyzePortfolio(p, fallbackPrices(), T).holdings, T);
    expect(e.map((x) => x.on)).toEqual([...e.map((x) => x.on)].sort());
    expect(e.some((x) => x.kind === "retire")).toBe(true);
    expect(e.length).toBeGreaterThan(3);
  });
});

describe("checks", () => {
  it("matches a statement with what was listed", () => {
    const f = (id: string, o: Partial<MutualFundHolding>): MutualFundHolding => ({ id, bucket: "mutualFund", schemeName: "Alpha Fund", amfiCode: "100001", category: "Large Cap", invested: 100, currentValue: 100, units: 10, purchaseDate: "2024-01-01", ...o });
    const r = compareFunds([f("a", {}), f("b", { amfiCode: "100002", schemeName: "Beta Fund", units: 5 }), f("c", { amfiCode: "100003", schemeName: "Gamma Fund" }), f("d", { amfiCode: "100009", owner: "Spouse" })], [f("1", {}), f("2", { amfiCode: "100002", schemeName: "Beta Fund", units: 4 }), f("3", { amfiCode: "100004", schemeName: "New Fund" })]);
    expect(r.rows.map((x) => x.state)).toEqual(["same", "different", "new"]);
    expect(r.rows[1].units).toEqual([5, 4]);
    expect(r.missing).toEqual(["Gamma Fund"]);
  });
  it("cuts linked charges in proportion, and spares medicines", () => {
    const r = roomCut({ limit: 5_000, room: 10_000, days: 2, linked: 100_000, spared: 50_000 });
    expect([r.bill, r.paid, r.you, r.rentGap]).toEqual([170_000, 110_000, 60_000, 10_000]);
    expect(roomCut({ limit: 5_000, room: 4_000, days: 2, linked: 1, spared: 1 }).you).toBe(0);
  });
  it("counts answers, and every question has a good one", () => {
    for (const q of HEALTH) expect(q.options.some((o) => o.mark === "good")).toBe(true);
    expect(judge({ own: 2, room: 0 })).toMatchObject({ done: 2, weak: [{}], good: [{}] });
  });
  it("gives no advice on any new screen", () => {
    const files = ["dashboard/Sold", "dashboard/Mix", "dashboard/Later", "pages/more"].map((f) => readFileSync(`components/${f}.tsx`, "utf8")).join("\n") + readFileSync("lib/health.ts", "utf8");
    const strings = files.match(/"[A-Z][^"\n]{12,}"|>[A-Z][^<>{}\n]{12,}</g) ?? [];
    expect(strings.length).toBeGreaterThan(80);
    for (const s of strings) { const t = s.slice(1, -1); expect([t, ADVICE.some((r) => r.test(t)) || PREDICTION.some((r) => r.test(t))]).toEqual([t, false]); }
  });
});
