import { describe, expect, it } from "vitest";
import { ASSET_TYPES, postTaxRate, type Goal } from "@/lib/catalog";
import { compareSwitch, exitFacts, pastFromPrices, pastFromRate } from "@/lib/compare";
import { findFits, lockYearsFor, type Answers, type Comfort } from "@/lib/fitFinder";
import { categoryOf, fundStats, navOn, parseHistory } from "@/lib/marketData";
import { analyzePortfolio, irrPct, policyReturns, policyTaxReason, premiumsPaid } from "@/lib/mathEngine";
import { RATES, typicalFdRate } from "@/lib/rates";
import { createSamplePortfolio, DEFAULT_SETTINGS as S, fallbackPrices } from "@/lib/samplePortfolio";
import type { BankHolding, Holding, InsuranceHolding, OtherHolding } from "@/lib/types";
import { violations } from "./helpers/wordingRules";

const TODAY = "2026-12-27";
const policy = (o: Partial<InsuranceHolding> = {}): InsuranceHolding => ({
  id: "p", bucket: "insurance", policyName: "Policy", policyType: "Traditional", annualPremium: 50_000, premiumYears: 10, startDate: "2020-12-27",
  maturityDate: "2040-12-27", maturityAmount: 1_000_000, sumAssured: 1_000_000, surrenderValue: 200_000, ...o,
});
const run = (holdings: Holding[]) => analyzePortfolio({ version: 1, settings: S, holdings }, fallbackPrices(), TODAY);
const answers = (o: Partial<Answers> = {}): Answers => ({ goal: "growth", years: 10, comfort: "some", age: 40, girlUnder10: false, salaried: true, ...o });
const ids = (xs: { type: { id: string } }[]) => xs.map((x) => x.type.id);

describe("IRR and insurance", () => {
  it("solves a known case", () => {
    expect(irrPct([{ years: 0, amount: -100 }, { years: 2, amount: 121 }])).toBeCloseTo(10, 6);
    expect(irrPct([{ years: 0, amount: -100 }])).toBeNull();
  });
  it("balances: premiums compounded at the policy's return equal the maturity amount", () => {
    const r = policyReturns(policy(), [policy()], S, TODAY).wholePct / 100;
    const fv = Array.from({ length: 10 }, (_, i) => 50_000 * (1 + r) ** (20 - i)).reduce((a, b) => a + b);
    expect(fv / 1_000_000).toBeCloseTo(1, 2);
  });
  it("counts premiums paid and never more than the plan", () => {
    expect(premiumsPaid(policy(), TODAY)).toBe(7);
    expect(premiumsPaid(policy(), "2045-01-01")).toBe(10);
  });
  it("applies the premium limits", () => {
    expect(policyTaxReason(policy(), [policy()])).toBeNull();
    expect(policyTaxReason(policy({ sumAssured: 400_000 }), [])).toMatch(/10%/);
    const a = policy({ startDate: "2024-01-01", annualPremium: 300_000, sumAssured: 5_000_000 });
    expect(policyTaxReason(a, [a])).toBeNull();
    expect(policyTaxReason(a, [a, { ...a, id: "q" }])).toMatch(/₹5L/);
    const old = { ...a, startDate: "2022-01-01" };
    expect(policyTaxReason(old, [old, old])).toBeNull();
    const u = policy({ policyType: "ULIP", startDate: "2022-01-01", annualPremium: 260_000, sumAssured: 5_000_000 });
    expect(policyTaxReason(u, [u])).toMatch(/2.5L/);
  });
});

describe("new holdings", () => {
  const scheme = (schemeType: BankHolding["schemeType"], ratePct: number): BankHolding => ({
    id: schemeType, bucket: "bank", bankName: "Post office", schemeType, principal: 900_000, ratePct, startDate: "2025-12-27", maturityDate: "2030-12-27", taxSlabPct: null, currentValue: null, originalSubscriber: false,
  });
  it("keeps payout schemes at face value, compounds others yearly, and leaves both out of the DICGC check", () => {
    const a = run([scheme("SCSS", 8.2), scheme("NSC", 7.7), scheme("SSY", 8.2)]);
    expect(a.holdings[0].value).toBe(900_000);
    expect(a.holdings[1].value).toBeCloseTo(900_000 * 1.077 ** (365 / 365.25), 4);
    expect(a.holdings[2].postTaxPct).toBe(8.2);
    expect(a.metrics.uninsuredDepositsInr).toBe(0);
  });
  it("shares one ₹1.25L exemption between shares and funds", () => {
    const shares: OtherHolding = { id: "o", bucket: "other", kind: "Shares and equity ETFs", name: "Shares", invested: 100_000, currentValue: 225_000, ratePct: null, purchaseDate: "2024-01-01" };
    expect(run([shares]).holdings[0].taxIfRealised).toBe(0);
    expect(run([shares, { ...shares, id: "o2" }]).holdings[0].taxIfRealised).toBeCloseTo(7_812.5, 6);
  });
  it("prices a token outside the built-in list by its CoinGecko id", () => {
    const p = fallbackPrices();
    p.crypto["pepe"] = { price: 2, source: "live", asOf: null };
    const a = analyzePortfolio({ version: 1, settings: S, holdings: [{ id: "c", bucket: "crypto", symbol: "PEPE", coinId: "pepe", quantity: 10, buyPrice: 1, buyCurrency: "INR", venue: "Indian exchange", purchaseDate: "2026-01-01" }] }, p, TODAY);
    expect(a.holdings[0].value).toBe(20);
  });
});

describe("switching", () => {
  const base = { value: 100_000, tax: 5_000, costPct: 1, stayPct: 5, movePct: 7, years: 5 };
  it("breaks even exactly where both paths meet", () => {
    const r = compareSwitch(base);
    expect(r.left).toBe(94_000);
    const at = compareSwitch({ ...base, years: r.breakEvenYears! });
    expect(at.moveValue).toBeCloseTo(at.stayValue, 4);
  });
  it("never breaks even at a lower or equal rate, and is instant when leaving is free", () => {
    expect(compareSwitch({ ...base, movePct: 5 }).breakEvenYears).toBeNull();
    expect(compareSwitch({ ...base, tax: 0, costPct: 0 }).breakEvenYears).toBe(0);
    expect(compareSwitch({ ...base, tax: 0, costPct: 0, movePct: 4 }).breakEvenYears).toBeNull();
  });
  it("gives facts for every sample holding, and blocks locked ones", () => {
    const p = createSamplePortfolio(TODAY);
    const a = analyzePortfolio(p, fallbackPrices(), TODAY);
    const f = Object.fromEntries(p.holdings.map((h) => [h.id, exitFacts(h, a.holdings.find((v) => v.id === h.id)!, p.holdings, S, TODAY)]));
    expect(f["s-ppf"].blocked).toMatch(/PPF/);
    expect(f["s-epf"].blocked).toMatch(/EPF/);
    expect(f["s-fd1"]).toMatchObject({ tax: 0, blocked: null });
    expect(f["s-sgb"].tax).toBe(17_500);
    expect(f["s-ins"].stayPct).toBeGreaterThan(5);
    expect(f["s-c1"].stayPct).toBeNull();
  });
});

describe("same money, different places", () => {
  it("taxes each kind by its own rule", () => {
    const at = (t: Parameters<typeof pastFromPrices>[2], from = "2023-12-27") => pastFromPrices(100_000, 2, t, from, TODAY, S).afterTax;
    expect(at("free")).toBe(200_000);
    expect(at("equity")).toBe(200_000);
    expect(at("equity", "2026-06-27")).toBe(180_000);
    expect(at("debt")).toBe(170_000);
    expect(at("debt", "2022-12-27")).toBe(187_500);
    expect(at("crypto")).toBe(170_000);
  });
  it("compounds fixed rates after yearly tax", () => {
    const r = pastFromRate(100_000, 7, false, "2023-12-27", TODAY, S);
    expect(r.yearlyPct).toBeCloseTo(4.9, 8);
    expect(r.realValue).toBeLessThan(100_000);
  });
});

describe("fund history", () => {
  const h = parseHistory("122639", { meta: { scheme_name: "X" }, data: [
    { date: "24-12-2026", nav: "121" }, { date: "24-06-2026", nav: "60" }, { date: "24-12-2025", nav: "110" }, { date: "26-12-2023", nav: "bad" }, { date: "22-12-2023", nav: "100" },
  ] });
  it("finds returns, the worst fall, and gaps", () => {
    const s = fundStats(h);
    expect(s.y1).toBeCloseTo(10, 8);
    expect(s.y3).toBeCloseTo((1.21 ** (1 / 3) - 1) * 100, 8);
    expect(s.y5).toBeNull();
    expect(s.worstFallPct).toBeCloseTo((60 / 110 - 1) * 100, 8);
    expect(navOn(h, "2024-06-01")).toBeNull();
  });
  it("reads official categories", () => {
    expect(categoryOf("Equity Scheme - Small Cap Fund", "").category).toBe("Small Cap");
    expect(categoryOf("Income/Debt Oriented Schemes - Short Term Fund", "").tax).toBe("debt");
    expect(categoryOf("Equity Scheme - Large & Mid Cap Fund", "").category).toBe("Flexi Cap");
    expect(categoryOf("Hybrid Scheme - Aggressive Hybrid Fund", "").tax).toBe("equity");
  });
});

describe("rates", () => {
  it("are present for every fixed type and sensible", () => {
    expect(RATES.bankFd.banks).toHaveLength(25);
    expect(typicalFdRate(1)).toBeGreaterThan(6);
    for (const t of ASSET_TYPES) { const p = postTaxRate(t, 5, S); if (p !== null) expect(p).toBeGreaterThan(2); }
  });
});

describe("fit finder", () => {
  it("rules out by lock-in, age, eligibility and risk", () => {
    const short = findFits(answers({ goal: "short", years: 3, comfort: "none" }), S);
    expect(short.out.find((o) => o.type.id === "ppf")?.reason).toBe("Locked for 15 years, but you need the money in 3.");
    expect(short.fits.every((f) => f.type.risk === "Low")).toBe(true);
    expect(ids(findFits(answers({ goal: "income", years: 5, age: 59 }), S).fits)).not.toContain("scss");
    expect(ids(findFits(answers({ goal: "income", years: 5, age: 60 }), S).fits)[0]).toBe("scss");
    expect(ids(findFits(answers({ goal: "child", years: 15, girlUnder10: true }), S).fits)[0]).toBe("ssy");
  });
  it("uses age for retirement lock-ins, and never lists losing to inflation as a plus", () => {
    const nps = ASSET_TYPES.find((t) => t.id === "nps")!;
    expect([30, 50, 65].map((age) => lockYearsFor(nps, age))).toEqual([15, 10, 3]);
    expect(ids(findFits(answers({ goal: "retirement", age: 50, years: 10 }), S).fits)).toEqual(expect.arrayContaining(["nps", "epf"]));
    const nsc = findFits(answers({ comfort: "none" }), S).fits.find((f) => f.type.id === "nsc")!;
    expect(nsc.reasons.join()).not.toMatch(/inflation/);
    expect(nsc.cautions[0]).toMatch(/does not beat/);
  });
  it("offers only reachable money for emergencies", () => expect(ids(findFits(answers({ goal: "emergency", years: 1, comfort: "high" }), S).fits).sort()).toEqual(["liquid-fund", "po-savings"]));
  it("shows crypto only to those who accept big falls over many years, and never first", () => {
    expect(ids(findFits(answers({ comfort: "some" }), S).fits)).not.toContain("crypto");
    expect(ids(findFits(answers({ comfort: "high", years: 5 }), S).fits)).not.toContain("crypto");
    const f = ids(findFits(answers({ comfort: "high", years: 15 }), S).fits);
    expect(f).toContain("crypto");
    expect(f[0]).not.toBe("crypto");
  });
  it("covers every type once, and never advises, predicts or names a product", () => {
    const m = run([policy()]).metrics;
    const bad = (t: string) => violations(t, m).filter((v) => v !== "ungrounded figure");
    for (const goal of ["emergency", "short", "income", "growth", "child", "retirement"] as Goal[])
      for (const comfort of ["none", "some", "high"] as Comfort[])
        for (const years of [1, 5, 20]) {
          const r = findFits(answers({ goal, comfort, years, girlUnder10: true, age: 62 }), S);
          expect(r.fits.length + r.out.length).toBe(ASSET_TYPES.length);
          for (const f of r.fits) for (const t of [...f.reasons, ...f.cautions, f.type.name]) expect([t, bad(t)]).toEqual([t, []]);
          for (const o of r.out) expect([o.reason, bad(o.reason)]).toEqual([o.reason, []]);
        }
  });
});
