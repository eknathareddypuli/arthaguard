/**
 * Indian tax and protection rules for tax year 2026-27 (Income-tax Act, 2025).
 * Every rate the app uses lives here, so a Budget change is a one-file edit.
 * Last reviewed: 27 December 2026.
 */
export const TAX_RULES = {
  taxYear: "2026-27",
  reviewedOn: "2026-12-27",
  cessPct: 4,
  equity: {
    longTermMonths: 12,
    shortTermPct: 20,
    longTermPct: 12.5,
    /** Per financial year, across all listed equity and equity funds. */
    annualExemptionInr: 125_000,
    typicalExitLoadMonths: 12,
  },
  /** Debt funds bought on or after this date are taxed at slab whatever the holding period. */
  debtFundSlabFrom: "2023-04-01",
  nonEquity: { longTermMonths: 24, longTermPct: 12.5 },
  sgb: { longTermMonths: 12, longTermPct: 12.5 },
  crypto: { gainsPct: 30, tdsPct: 1 },
  physicalGold: { longTermMonths: 24, longTermPct: 12.5 },
  goldFund: { longTermMonths: 12, longTermPct: 12.5 },
  insurance: {
    /** Traditional policies issued from this date lose the exemption above this yearly premium, added up. */
    traditionalFrom: "2023-04-01", traditionalPremiumLimit: 500_000,
    ulipFrom: "2021-02-01", ulipPremiumLimit: 250_000, ulipGainPct: 12.5,
    /** Yearly premium must stay within this share of the sum assured. */
    premiumToCover: [{ from: "2012-04-01", pct: 10 }, { from: "2003-04-01", pct: 20 }],
  },
  dicgcLimitInr: 500_000,
} as const;

export const RISK_THRESHOLDS = {
  cryptoAllocationPct: 20,
  liquidEmergencyPct: 15,
  fdPostTaxRealReturn: 0,
  singleAssetConcentrationPct: 35,
} as const;

/** Deposits maturing within this window count towards emergency liquidity. */
export const NEAR_MATURITY_DAYS = 30;

export const DISCLAIMER =
  "Educational analytics only. Not a SEBI-registered Investment Adviser. Crypto assets are unregulated and subject to 30% VDA tax.";
