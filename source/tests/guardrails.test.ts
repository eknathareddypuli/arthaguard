import { describe, expect, it } from "vitest";
import { ruleCards } from "@/lib/cautionRules";
import { analyzePortfolio, evaluateFlags } from "@/lib/mathEngine";
import { createSamplePortfolio, fallbackPrices } from "@/lib/samplePortfolio";
import type { PortfolioMetrics } from "@/lib/types";
import { cardViolations, violations } from "./helpers/wordingRules";

const m = analyzePortfolio(createSamplePortfolio("2026-12-27"), fallbackPrices(), "2026-12-27").metrics;

describe("wording rules catch what they should", () => {
  it.each([
    ["You should sell some of the crypto.", "advice"],
    ["Switch to index funds.", "advice"],
    ["Equity will likely outperform deposits.", "prediction"],
    ["Bitcoin is volatile.", "named product"],
    ["That could cost ₹98,76,543.", "ungrounded figure"],
  ])("blocks: %s", (text, why) => expect(violations(text, m)).toContain(why));
});

describe("caution cards", () => {
  const cases: [string, Partial<PortfolioMetrics>][] = [
    ["sample", {}],
    ["one holding dominates", { singleAssetConcentrationPct: 62.4 }],
    ["calm", { cryptoAllocationPct: 0, liquidEmergencyPct: 80, fdPostTaxRealReturn: null, uninsuredDepositsInr: 0, overlappingFundCount: 0 }],
  ];
  it.each(cases)("never advise, predict or name a product: %s", (_, change) => {
    const x = { ...m, ...change };
    const cards = ruleCards(evaluateFlags(x), x);
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      expect([c.title, cardViolations(c, x)]).toEqual([c.title, []]);
      expect(c.questionsToConsider).toHaveLength(2);
    }
  });
});
