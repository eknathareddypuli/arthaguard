import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { advanceTax, dueDates, interestInYear, nextDueDates, taxEvents, taxYearOf, type TaxInputs } from "@/lib/advanceTax";
import { holdingsFromCsv, holdingsToCsv } from "@/lib/csv";
import { addDays, addMonths } from "@/lib/dates";
import { baseName, commission, falls, grow, paysOut, rolling, twin, underwater, yardstickFor } from "@/lib/fundCheck";
import type { FundHistory } from "@/lib/marketData";
import { analyzePortfolio } from "@/lib/mathEngine";
import { coverFacts, prepay, retirement } from "@/lib/money";
import { redFlags, spreadScore } from "@/lib/redFlags";
import { createSamplePortfolio, DEFAULT_SETTINGS, fallbackPrices } from "@/lib/samplePortfolio";
import type { BankHolding, Loan, MutualFundHolding, Portfolio } from "@/lib/types";
import { portfolioSchema } from "@/lib/validation";
import { ADVICE, PREDICTION } from "./helpers/wordingRules";

const TODAY = "2026-12-28";
const hist = (from: string, days: number, nav: (i: number) => number, name = "Fund"): FundHistory => ({ code: "1", name, category: "", points: Array.from({ length: days }, (_, i) => ({ date: addDays(from, i), nav: nav(i) })) });
const fd = (o: Partial<BankHolding> = {}): BankHolding => ({ id: "b", bucket: "bank", bankName: "Bank A", schemeType: "FD", principal: 1_000_000, ratePct: 7, startDate: "2026-04-01", maturityDate: "2029-04-01", taxSlabPct: null, currentValue: null, originalSubscriber: false, ...o });

describe("fund check", () => {
  // 10% a year against 9%: the commission is what a steady 1 point gap leaves behind.
  const direct = hist("2018-01-01", 3000, (i) => 10 * 1.1 ** (i / 365.25), "Alpha Flexi Cap Fund - Direct Plan - Growth");
  const regular = hist("2018-01-01", 3000, (i) => 10 * 1.09 ** (i / 365.25), "Alpha Flexi Cap Fund - Regular Plan - Growth");
  it("works out what the regular plan has cost", () => {
    const on = regular.points[2999].date;
    const years = (d: string) => (Date.parse(on) - Date.parse(d)) / 86_400_000 / 365.25;
    const buys = [{ date: "2020-01-10", amount: 50_000 }, { date: "2023-06-10", amount: 20_000 }];
    const c = commission(regular, direct, buys)!;
    const want = buys.reduce((s, b) => s + b.amount * (1.1 ** years(b.date) - 1.09 ** years(b.date)), 0);
    expect(c.cost).toBeCloseTo(want, 2);
    expect(c.yearlyGapPct).toBeCloseTo(1, 2);
    expect(c.direct.yearlyPct).toBeCloseTo(10, 2);
    expect(commission(regular, direct, [{ date: "2012-01-01", amount: 1 }])).toBeNull();
  });
  it("finds the other plan of the same scheme, and no other scheme", () => {
    const hits = ["Alpha Flexi Cap Fund - Direct Plan - IDCW", "Alpha Focused Fund - Direct Plan - Growth", "Alpha Flexi Cap - Direct - Growth Option"].map((schemeName, i) => ({ schemeCode: i, schemeName }));
    expect(twin("Alpha Flexi Cap Fund - Regular Plan - Growth", hits)?.schemeCode).toBe(2);
    expect(twin("Alpha Flexi Cap Fund-Growth", hits)?.schemeCode).toBe(2);
    expect(twin("Alpha Small Cap Fund - Growth", hits)).toBeNull();
    expect(baseName("HDFC Mid-Cap Opportunities Fund - Growth Option - Regular Plan")).toBe("HDFC Mid-Cap Opportunities Fund");
    expect([paysOut("X - IDCW"), paysOut("X - Growth")]).toEqual([true, false]);
    expect([yardstickFor("Small Cap"), yardstickFor("Large Cap")]).toEqual(["s250", "n50"]);
  });
  it("puts the same purchases into an index", () => {
    const g = grow(direct, [{ date: "2020-01-01", amount: 1000 }], "2022-01-01")!;
    expect(g.value).toBeCloseTo(1000 * 1.1 ** (731 / 365.25), 4);
  });
  it("gives the best, middle and worst of every stretch", () => {
    const steady = rolling(direct, 3)!;
    expect([steady.best.pct, steady.worst.pct, steady.middle].every((x) => Math.abs(x - 10) < 0.02)).toBe(true);
    expect(steady.lostShare).toBe(0);
    // Doubles over the first 3 years, then halves over the next 3.
    const wave = rolling(hist("2018-01-01", 2192, (i) => (i <= 1096 ? 2 ** (i / 1096) : 2 ** (2 - i / 1096))), 3)!;
    expect(wave.best.pct).toBeCloseTo((2 ** (1 / 3) - 1) * 100, 0);
    expect(wave.worst.pct).toBeCloseTo((0.5 ** (1 / 3) - 1) * 100, 0);
    expect(wave.lostShare).toBeGreaterThan(45);
    expect(wave.lostShare).toBeLessThan(55);
    expect(rolling(hist("2024-01-01", 900, () => 10), 3)).toBeNull();
  });
  it("measures each fall and the time to recover", () => {
    const nav = [100, 120, 90, 60, 80, 121, 115, 100, 118];
    const f = falls(hist("2025-01-01", nav.length, (i) => nav[i]));
    expect(f.map((x) => [x.depthPct, x.peak.date, x.low.date, x.back, x.backDays])).toEqual([[50, "2025-01-02", "2025-01-04", "2025-01-06", 2], [expect.closeTo(17.355, 2), "2025-01-06", "2025-01-08", null, 1]]);
    expect(Math.min(...underwater(hist("2025-01-01", 30, (i) => (i < 8 ? 100 : 75))).map((x) => x.pct))).toBe(-25);
  });
});

describe("advance tax", () => {
  const none: TaxInputs = { year: 2026, short: 0, long: 0, crypto: 0, other: 0, tds: 0, paid: 0, senior: false };
  it("knows the tax year and the four dates", () => {
    expect([taxYearOf("2027-03-31"), taxYearOf("2027-04-01"), taxYearOf(TODAY)]).toEqual([2026, 2027, 2026]);
    expect(dueDates(2026)).toEqual([{ date: "2026-06-15", pct: 15 }, { date: "2026-09-15", pct: 45 }, { date: "2026-12-15", pct: 75 }, { date: "2027-03-15", pct: 100 }]);
    expect(nextDueDates(TODAY).map((d) => d.date)).toEqual(["2027-03-15", "2027-06-15", "2027-09-15", "2027-12-15"]);
    expect(taxEvents(TODAY)).toHaveLength(4);
  });
  it("counts only this year's interest", () => {
    // 7% compounded quarterly earns 7.18% in the first year, and the same on the grown sum in the second.
    expect(interestInYear(fd(), 2026)).toBeCloseTo(71_808, -2);
    expect(interestInYear(fd({ startDate: "2025-04-01" }), 2026)).toBeCloseTo(71_808 * 1.071808, -2);
    expect(interestInYear(fd({ maturityDate: "2026-10-01" }), 2026)).toBeCloseTo(35_380, -2);
    expect(interestInYear(fd({ maturityDate: "2026-03-01", startDate: "2024-01-01" }), 2026)).toBe(0);
    expect(interestInYear(fd({ startDate: "2027-05-01" }), 2026)).toBe(0);
    expect(interestInYear(fd({ schemeType: "PPF" }), 2026)).toBe(0);
    expect(interestInYear(fd({ schemeType: "SCSS", ratePct: 8.2, startDate: "2024-01-01" }), 2026)).toBeCloseTo(82_000, 0);
    // RD: twelve instalments of 10,000 at 7%.
    expect(interestInYear(fd({ schemeType: "RD", principal: 10_000 }), 2026)).toBeCloseTo(4_600, -3);
  });
  it("adds each kind at its own rate, with cess, and takes off TDS and what was paid", () => {
    const r = advanceTax([fd(), fd({ id: "c", owner: "Spouse" })], DEFAULT_SETTINGS, { ...none, short: 100_000, long: 225_000, crypto: 50_000, other: 100_000, tds: 7_000, paid: 20_000 }, TODAY);
    const want = (71_808 * 0.3 + 100_000 * 0.3 + 100_000 * 0.2 + 100_000 * 0.125 + 50_000 * 0.3) * 1.04 - 7_000;
    expect(r.afterTds).toBeCloseTo(want, -2);
    expect(r.interest).toHaveLength(1);
    expect(r.rows.map((x) => x.past)).toEqual([true, true, true, false]);
    expect(r.rows[2].left).toBeCloseTo(r.afterTds * 0.75 - 20_000, 6);
  });
  it("asks nothing below ₹10,000 or from seniors", () => {
    expect(advanceTax([], DEFAULT_SETTINGS, { ...none, other: 32_000 }, TODAY).due).toBe(false);
    expect(advanceTax([], DEFAULT_SETTINGS, { ...none, other: 32_100 }, TODAY).due).toBe(true);
    expect(advanceTax([], DEFAULT_SETTINGS, { ...none, other: 9e5, senior: true }, TODAY)).toMatchObject({ due: false });
  });
});

describe("life planning", () => {
  it("shortens a loan by the textbook amount", () => {
    const l: Loan = { id: "l", kind: "Home loan", name: "Flat", outstanding: 1_000_000, asOf: TODAY, ratePct: 9, emi: 12_667.58 };
    const r = prepay(l, 2_000, 0, TODAY);
    // n = -ln(1 - P r / E) / ln(1 + r)
    expect(r.then.monthsLeft).toBe(Math.ceil(-Math.log(1 - (1e6 * 0.0075) / 14_667.58) / Math.log(1.0075)));
    expect(r.interestSaved).toBeGreaterThan(100_000);
    expect(prepay(l, 0, 1_000_000, TODAY).then.owed).toBe(0);
    expect(prepay({ ...l, emi: 1_000 }, 0, 0, TODAY).monthsSaved).toBeNull();
  });
  it("runs retirement money down month by month", () => {
    // No growth and no inflation: 60 lakh at 50,000 a month is exactly 10 years.
    expect(retirement({ have: 6_000_000, save: 0, years: 0, spend: 50_000, before: 0, after: 0 }, 0).lastsYears).toBe(10);
    const r = retirement({ have: 1_000_000, save: 10_000, years: 10, spend: 40_000, before: 8, after: 6 }, 6);
    const m = 1.08 ** (1 / 12) - 1;
    expect(r.atStart).toBeCloseTo(1e6 * 1.08 ** 10 + (10_000 * (1.08 ** 10 - 1)) / m, 0);
    expect(r.spendThen).toBeCloseTo(40_000 * 1.06 ** 10, 4);
    // Growth equal to inflation: it lasts as many months as the pot holds.
    expect(Math.abs(r.lastsYears - r.atStart / r.spendThen / 12)).toBeLessThan(0.1);
    expect(retirement({ have: 1e9, save: 0, years: 0, spend: 1000, before: 0, after: 5 }, 0).capped).toBe(true);
  });
  it("clears loans before counting years of cover", () => {
    expect(coverFacts(10_000_000, 2_000_000, 20_000, 70_000)).toEqual({ afterLoans: 8_000_000, spend: 50_000, years: 8_000_000 / 50_000 / 12, loansLeft: 0 });
    expect(coverFacts(1_000_000, 2_000_000, 0, 10_000)).toMatchObject({ years: 0, loansLeft: 1_000_000 });
  });
});

describe("red flags", () => {
  const p = createSamplePortfolio(TODAY);
  const prices = fallbackPrices();
  const analysis = analyzePortfolio(p, prices, TODAY);
  it("lists every caution once, worst first, without advice", () => {
    const f = redFlags({ holdings: p.holdings, loans: [...p.loans!, { id: "cc", kind: "Credit card", name: "Card", outstanding: 50_000, asOf: TODAY, ratePct: 42, emi: 1_000 }], monthly: 200_000, analysis, settings: p.settings, prices, today: TODAY });
    const order = f.map((x) => ["high", "medium", "low"].indexOf(x.severity));
    expect(order).toEqual([...order].sort());
    expect(new Set(f.map((x) => x.id)).size).toBe(f.length);
    expect(f.map((x) => x.id)).toEqual(expect.arrayContaining(["months", "l-cc", "cryptoVolatility"]));
    for (const t of f.flatMap((x) => [x.title, ...x.items])) for (const re of [...ADVICE, ...PREDICTION]) expect(t).not.toMatch(re);
  });
  it("scores spread between one bank and many names", () => {
    const run = (hs: Portfolio["holdings"]) => spreadScore(hs, analyzePortfolio({ version: 1, settings: DEFAULT_SETTINGS, holdings: hs }, prices, TODAY));
    expect(run([fd()])).toBeNull();
    expect(run([fd(), fd({ id: "2" })])!.score).toBe(0);
    const many = run(Array.from({ length: 12 }, (_, i) => fd({ id: `${i}`, bankName: `Bank ${i}` })))!;
    expect(many.parts.map((x) => Math.round(x.points))).toEqual([0, 33, 33]);
    expect(spreadScore(p.holdings, analysis)!.score).toBeGreaterThan(50);
  });
});

it("keeps the new fields through saving and CSV", () => {
  const f: MutualFundHolding = { id: "f", bucket: "mutualFund", schemeName: "Fund", amfiCode: "122639", category: "Flexi Cap", invested: 300, currentValue: 400, units: 30, purchaseDate: "2024-01-05", lots: [{ date: "2024-01-05", units: 10.1234, cost: 100 }, { date: "2024-02-05", units: 19.8766, cost: 200.5 }] };
  expect(holdingsFromCsv(holdingsToCsv([f], TODAY), TODAY, () => "f").holdings).toEqual([f]);
  const p: Portfolio = { version: 1, settings: DEFAULT_SETTINGS, holdings: [f], where: { f: "Blue file" }, cover: { life: 1e7, years: 10 }, retirement: { have: 1, save: 0, years: 3, spend: 5, before: 7, after: -1 }, advanceTax: { year: 2026, short: 0, long: 0, crypto: 0, other: 5, tds: 0, paid: 0, senior: true } };
  expect(portfolioSchema.parse(JSON.parse(JSON.stringify(p)))).toEqual(p);
  expect(portfolioSchema.safeParse({ ...p, where: { f: "ABCDE1234F" } }).success).toBe(false);
  // Two purchases a month apart give a dated return, not a lump one.
  const a = analyzePortfolio(p, { ...fallbackPrices(), nav: {} }, TODAY).holdings[0];
  expect(a.annualised).toBe(true);
  expect(addMonths("2024-01-05", 1)).toBe("2024-02-05");
});

it("new screens never advise or predict", () => {
  const files = ["FundCheck", "Plan", "RedFlags", "FamilyFile", "StatementImport", "ImportDialog"].map((f) => `components/dashboard/${f}.tsx`);
  const strings = files.flatMap((f) => readFileSync(f, "utf8").match(/"[A-Z][^"\n]{12,}"|>[A-Z][^<>{}\n]{12,}</g) ?? []);
  expect(strings.length).toBeGreaterThan(80);
  for (const text of strings) for (const re of [...ADVICE, ...PREDICTION]) expect(text).not.toMatch(re);
});
