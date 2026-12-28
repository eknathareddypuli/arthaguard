import { addMonths } from "./dates";
import type { BankHolding, IsoDate, Portfolio, PriceBook, Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = { taxSlabPct: 30, inflationPct: 6, includeCess: false };

/** Sample rows carry an "s-" id, and imported or typed ones never do. */
export const isSample = (p: Portfolio) => p.holdings.some((h) => h.id.startsWith("s-"));

/** Invented holdings. Dates are relative to today so the demo never goes stale. */
export function createSamplePortfolio(today: IsoDate): Portfolio {
  const ago = (m: number) => addMonths(today, -m);
  const ahead = (m: number) => addMonths(today, m);
  const bank = (h: Partial<BankHolding> & Pick<BankHolding, "id" | "bankName" | "schemeType" | "principal" | "ratePct" | "startDate">): BankHolding => ({
    bucket: "bank", maturityDate: null, taxSlabPct: null, currentValue: null, originalSubscriber: false, ...h,
  });
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    holdings: [
      bank({ id: "s-fd1", bankName: "HDFC Bank", schemeType: "FD", principal: 600_000, ratePct: 7, startDate: ago(21), maturityDate: ahead(15) }),
      bank({ id: "s-fd2", bankName: "State Bank of India", schemeType: "FD", principal: 300_000, ratePct: 6.6, startDate: ago(10), maturityDate: ahead(26) }),
      bank({ id: "s-rd1", bankName: "ICICI Bank", schemeType: "RD", principal: 10_000, ratePct: 6.75, startDate: ago(14), maturityDate: ahead(10) }),
      bank({ id: "s-ppf", bankName: "State Bank of India", schemeType: "PPF", principal: 450_000, ratePct: 7.1, startDate: ago(9), maturityDate: ahead(87) }),
      bank({ id: "s-sgb", bankName: "RBI Gold Bond", schemeType: "SGB", principal: 150_000, ratePct: 2.5, startDate: ago(46), maturityDate: ahead(50), currentValue: 290_000, originalSubscriber: true }),
      bank({ id: "s-sav", bankName: "HDFC Bank", schemeType: "Savings", principal: 120_000, ratePct: 2.5, startDate: ago(1) }),
      { id: "s-mf1", bucket: "mutualFund", schemeName: "Parag Parikh Flexi Cap Fund - Direct Growth", amfiCode: "122639", category: "Flexi Cap", invested: 200_000, currentValue: 248_672, units: 2_600, purchaseDate: ago(26) },
      { id: "s-mf2", bucket: "mutualFund", schemeName: "SBI Large Cap Fund - Direct Growth", amfiCode: "119598", category: "Large Cap", invested: 160_000, currentValue: 194_476, units: 1_800, purchaseDate: ago(30) },
      { id: "s-mf3", bucket: "mutualFund", schemeName: "SBI Small Cap Fund - Direct Growth", amfiCode: "125497", category: "Small Cap", invested: 142_000, currentValue: 148_539, units: 700, purchaseDate: ago(8) },
      { id: "s-mf4", bucket: "mutualFund", schemeName: "HDFC Short Term Fund - Direct Growth", amfiCode: "119016", category: "Debt", invested: 128_000, currentValue: 142_547, units: 4_000, purchaseDate: ago(20) },
      { id: "s-c1", bucket: "crypto", symbol: "BTC", quantity: 0.18, buyPrice: 3_900_000, coinId: null, buyCurrency: "INR", venue: "Indian exchange", purchaseDate: ago(28) },
      { id: "s-c2", bucket: "crypto", symbol: "ETH", quantity: 0.9, buyPrice: 2_150, coinId: null, buyCurrency: "USDT", venue: "Self-custody wallet", purchaseDate: ago(18) },
      { id: "s-c3", bucket: "crypto", symbol: "SOL", quantity: 10, buyPrice: 11_800, coinId: null, buyCurrency: "INR", venue: "Indian exchange", purchaseDate: ago(15) },
      { id: "s-c4", bucket: "crypto", symbol: "SUI", quantity: 800, buyPrice: 1.05, coinId: null, buyCurrency: "USDT", venue: "Offshore exchange", purchaseDate: ago(7) },
      { id: "s-ins", bucket: "insurance", policyName: "LIC endowment policy", policyType: "Traditional", annualPremium: 48_000, premiumYears: 16, startDate: ago(74), maturityDate: ahead(178), maturityAmount: 1_550_000, sumAssured: 1_000_000, surrenderValue: 190_000 },
      { id: "s-epf", bucket: "other", kind: "EPF", name: "Provident fund", invested: 410_000, currentValue: 520_000, ratePct: 8.25, purchaseDate: ago(70) },
      { id: "s-gold", bucket: "other", kind: "Gold", name: "Gold coins", invested: 120_000, currentValue: 190_000, ratePct: null, grams: 18, purity: 22, purchaseDate: ago(40) },
    ],
  };
}

/** Real prices from 27 December 2026, shown with that date when nothing newer can be reached. */
export const FALLBACK_CRYPTO_INR: Record<string, number> = {
  USDT: 92.84, BTC: 4_635_344, ETH: 148_238, SOL: 5_629.91, SUI: 53.25,
};
export const FALLBACK_AS_OF = "2026-12-27T17:11:00Z";
export const FALLBACK_GOLD_GRAM = 10_868.98;
export const FALLBACK_USD_INR = 92.8;
/** NAVs published for 24 December 2026. */
export const FALLBACK_NAV: Record<string, number> = {
  "122639": 95.6431, "119598": 108.0422, "125497": 212.1983, "119016": 35.6368,
};
export const FALLBACK_NAV_DATE = "2026-12-24";

export function fallbackPrices(): PriceBook {
  const at = (price: number, asOf: string) => ({ price, source: "sample" as const, asOf, changePct: null });
  return {
    crypto: Object.fromEntries(Object.entries(FALLBACK_CRYPTO_INR).map(([k, price]) => [k, at(price, FALLBACK_AS_OF)])),
    nav: Object.fromEntries(Object.entries(FALLBACK_NAV).map(([k, price]) => [k, at(price, FALLBACK_NAV_DATE)])),
    gold: at(FALLBACK_GOLD_GRAM, FALLBACK_AS_OF),
    usdInr: at(FALLBACK_USD_INR, FALLBACK_AS_OF),
    fetchedAt: null,
  };
}
