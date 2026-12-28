import { describe, expect, it } from "vitest";
import { addMonths, monthsBetween } from "@/lib/dates";
import {
  analyzePortfolio, bankAccrual, effectiveTaxPct, evaluateFlags, fundTaxClass, ltcgTaxableShare,
  overlappingFunds, periodReturn, postTaxYieldPct, realReturnPct, uninsuredDeposits,
} from "@/lib/mathEngine";
import { createSamplePortfolio, DEFAULT_SETTINGS, fallbackPrices } from "@/lib/samplePortfolio";
import type { BankHolding, CryptoHolding, Holding, MutualFundHolding, Portfolio } from "@/lib/types";

const TODAY = "2026-12-27";
// Round prices keep the expected results easy to check by hand.
const real = fallbackPrices();
const prices = { ...real, crypto: { ...real.crypto, BTC: { ...real.crypto.BTC, price: 6_000_000 }, USDT: { ...real.crypto.USDT, price: 92 } } };
const bank = (o: Partial<BankHolding> = {}): BankHolding => ({
  id: "b", bucket: "bank", bankName: "Bank A", schemeType: "FD", principal: 100_000, ratePct: 7, startDate: "2025-12-27",
  maturityDate: "2028-12-27", taxSlabPct: null, currentValue: null, originalSubscriber: false, ...o,
});
const fund = (o: Partial<MutualFundHolding> = {}): MutualFundHolding => ({
  id: "f", bucket: "mutualFund", schemeName: "Fund", amfiCode: null, category: "Large Cap", invested: 100_000,
  currentValue: 150_000, units: null, purchaseDate: "2024-12-27", ...o,
});
const coin = (o: Partial<CryptoHolding> = {}): CryptoHolding => ({
  id: "c", bucket: "crypto", symbol: "BTC", quantity: 1, buyPrice: 5_000_000, coinId: null, buyCurrency: "INR", venue: "Indian exchange", purchaseDate: "2024-12-27", ...o,
});
const run = (holdings: Holding[], s: Partial<Portfolio["settings"]> = {}) =>
  analyzePortfolio({ version: 1, settings: { ...DEFAULT_SETTINGS, ...s }, holdings }, prices, TODAY);

describe("dates", () => {
  it("clamps month ends and counts completed months", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(monthsBetween("2026-01-31", "2026-02-28")).toBe(1);
    expect(monthsBetween("2025-12-28", "2026-12-27")).toBe(11);
    expect(monthsBetween("2025-12-27", "2026-12-27")).toBe(12);
  });
});

describe("yield primitives", () => {
  it("matches the spec example: 7% at a 30% slab is 4.9%", () => expect(postTaxYieldPct(7, 30)).toBeCloseTo(4.9, 10));
  it("adds cess on request", () => expect(effectiveTaxPct(30, true)).toBeCloseTo(31.2, 10));
  it("uses the Fisher relation", () => expect(realReturnPct(4.9, 6)).toBeCloseTo(-1.0377, 3));
  it("annualises from 12 months only", () => {
    expect(periodReturn(100, 121, "2024-12-27", TODAY)).toMatchObject({ annualised: true });
    expect(periodReturn(100, 121, "2024-12-27", TODAY).pct).toBeCloseTo(10, 1);
    expect(periodReturn(100, 110, "2026-06-27", TODAY)).toEqual({ pct: expect.closeTo(10, 8), annualised: false });
  });
});

describe("bank schemes", () => {
  it("compounds an FD quarterly", () => expect(bankAccrual(bank(), TODAY).value).toBeCloseTo(100_000 * 1.0175 ** ((4 * 365) / 365.25), 4));
  it("stops accruing at maturity", () => {
    const h = bank({ startDate: "2020-01-01", maturityDate: "2021-01-01" });
    expect(bankAccrual(h, TODAY).value).toBeCloseTo(bankAccrual(h, "2021-01-01").value, 6);
  });
  it("counts RD instalments, and never past maturity", () => {
    const rd = bank({ schemeType: "RD", principal: 1_000, startDate: "2026-01-15", maturityDate: "2027-01-15" });
    expect(bankAccrual(rd, TODAY).invested).toBe(12_000);
    expect(bankAccrual(rd, "2030-01-01").invested).toBe(12_000);
    expect(bankAccrual(rd, TODAY).value).toBeGreaterThan(12_000);
  });
  it("leaves PPF untaxed", () => expect(run([bank({ schemeType: "PPF", ratePct: 7.1 })]).holdings[0].postTaxPct).toBe(7.1));
  it("a holding's own slab wins over the setting", () => expect(run([bank({ taxSlabPct: 20 })]).holdings[0].postTaxPct).toBeCloseTo(5.6, 10));
  it("exempts SGB gains only for original subscribers", () => {
    const sgb = { schemeType: "SGB" as const, ratePct: 2.5, startDate: "2022-12-27", maturityDate: "2030-12-27", currentValue: 200_000 };
    expect(run([bank({ ...sgb, originalSubscriber: true })]).holdings[0].taxIfRealised).toBe(0);
    expect(run([bank({ ...sgb, originalSubscriber: false })]).holdings[0].taxIfRealised).toBe(12_500);
  });
  it("groups deposits by bank for the insurance limit", () => {
    const a = bank({ principal: 400_000, startDate: TODAY });
    expect(uninsuredDeposits([a, { ...a, bankName: "Bank B" }], TODAY)).toBe(0);
    expect(uninsuredDeposits([a, { ...a, bankName: " bank  a " }], TODAY)).toBeCloseTo(300_000, 6);
    expect(uninsuredDeposits([{ ...a, principal: 900_000, schemeType: "PPF" }], TODAY)).toBe(0);
  });
});

describe("mutual fund tax windows", () => {
  it("needs MORE than 12 months for long-term equity", () => {
    expect(fundTaxClass("Large Cap", "2025-12-27", TODAY)).toBe("equityShort");
    expect(fundTaxClass("Large Cap", "2025-12-26", TODAY)).toBe("equityLong");
  });
  it("taxes debt funds at slab from April 2023, and older ones at 12.5% after 24 months", () => {
    expect(fundTaxClass("Debt", "2023-04-01", TODAY)).toBe("slab");
    expect(fundTaxClass("Debt", "2023-03-31", TODAY)).toBe("nonEquityLong");
    expect(fundTaxClass("Other Hybrid", "2025-06-01", TODAY)).toBe("slab");
    expect(fundTaxClass("Other Hybrid", "2024-06-01", TODAY)).toBe("nonEquityLong");
  });
  it("applies the yearly exemption once across all equity", () => {
    const f = fund({ invested: 100_000, currentValue: 225_000 });
    expect(ltcgTaxableShare([f], prices, TODAY)).toBe(0);
    expect(ltcgTaxableShare([f, f], prices, TODAY)).toBeCloseTo(0.5, 10);
    expect(run([f, { ...f, id: "g" }]).holdings[0].taxIfRealised).toBeCloseTo(7_812.5, 6);
  });
  it("taxes short-term equity at 20% and never taxes a loss", () => {
    expect(run([fund({ purchaseDate: "2026-06-01" })]).holdings[0].taxIfRealised).toBe(10_000);
    expect(run([fund({ currentValue: 80_000 })]).holdings[0].taxIfRealised).toBe(0);
  });
  it("prices units at NAV, and falls back to the entered value", () => {
    expect(run([fund({ amfiCode: "122639", units: 1_000 })]).holdings[0].value).toBeCloseTo(95_643.1, 4);
    expect(run([fund({ amfiCode: "999999", units: 1_000 })]).holdings[0].value).toBe(150_000);
  });
  it("counts likely overlap by category", () => {
    expect(overlappingFunds([fund(), fund({ category: "Flexi Cap" })])).toBe(2);
    expect(overlappingFunds([fund(), fund({ category: "Small Cap" }), fund({ category: "Debt" })])).toBe(0);
  });
});

describe("crypto", () => {
  it("taxes each gain at 30% with no set-off of losses", () => {
    const { metrics } = run([coin({ id: "1" }), coin({ id: "2", buyPrice: 9_000_000 })]);
    expect(metrics.cryptoTaxIfSoldInr).toBe(300_000);
    expect(metrics.cryptoUnrealisedLossInr).toBe(3_000_000);
    expect(metrics.cryptoTdsIfSoldInr).toBe(120_000);
  });
  it("converts USDT cost, and shows cost when there is no price", () => {
    expect(run([coin({ symbol: "SUI", buyPrice: 1, buyCurrency: "USDT" })]).holdings[0].invested).toBe(92);
    expect(run([coin({ symbol: "ADA", buyPrice: 50 })]).holdings[0]).toMatchObject({ value: 50, valuedBy: "unavailable" });
  });
});

describe("flags", () => {
  const base = { totalValueInr: 1, cryptoAllocationPct: 20, liquidEmergencyPct: 15, fdPostTaxRealReturn: 0, singleAssetConcentrationPct: 35, uninsuredDepositsInr: 0, overlappingFundCount: 0 };
  const on = (m: typeof base) => evaluateFlags(m).filter((f) => f.triggered).map((f) => f.id);
  it("does not trigger exactly on a threshold", () => expect(on(base)).toEqual([]));
  it("triggers just past each threshold", () =>
    expect(on({ ...base, cryptoAllocationPct: 20.01, liquidEmergencyPct: 14.99, fdPostTaxRealReturn: -0.01, singleAssetConcentrationPct: 35.01 }))
      .toEqual(["cryptoVolatility", "liquidityCrunch", "concentration", "inflationErosion"]));
  it("stays quiet for an empty portfolio", () => {
    const a = run([]);
    expect(a.flags.some((f) => f.triggered)).toBe(false);
    expect(Object.values(a.metrics).every((v) => v === null || Number.isFinite(v))).toBe(true);
  });
});

describe("sample portfolio", () => {
  const a = analyzePortfolio(createSamplePortfolio(TODAY), prices, TODAY);
  it("adds up", () => {
    expect(a.holdings.reduce((s, h) => s + h.weightPct, 0)).toBeCloseTo(100, 8);
    expect(a.buckets.reduce((s, b) => s + b.value, 0)).toBeCloseTo(a.metrics.totalValueInr, 4);
    for (const h of a.holdings) expect(h.postTaxPct).toBeLessThanOrEqual(h.preTaxPct + 1e-9);
  });
  it("shows several cautions but not every one", () => {
    const on = a.flags.filter((f) => f.triggered).map((f) => f.id);
    expect(on).toEqual(expect.arrayContaining(["cryptoVolatility", "liquidityCrunch", "inflationErosion"]));
    expect(on).not.toContain("concentration");
  });
});
