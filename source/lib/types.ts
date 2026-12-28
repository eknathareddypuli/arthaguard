/** Domain types. Storage-agnostic: the same shapes map 1:1 to db/schema.sql. */

export type BucketId = "bank" | "mutualFund" | "crypto" | "insurance" | "other";

export const BANK_SCHEME_TYPES = ["Savings", "FD", "RD", "PPF", "SGB", "SCSS", "SSY", "NSC", "KVP", "MIS", "Post Office TD", "RBI Bond"] as const;
export type BankSchemeType = (typeof BANK_SCHEME_TYPES)[number];

export const MF_CATEGORIES = [
  "Large Cap",
  "Flexi Cap",
  "Mid Cap",
  "Small Cap",
  "Equity Hybrid",
  "Other Hybrid",
  "Debt",
] as const;
export type MfCategory = (typeof MF_CATEGORIES)[number];

export const POLICY_TYPES = ["Traditional", "ULIP"] as const;
export type PolicyType = (typeof POLICY_TYPES)[number];

export const OTHER_KINDS = ["EPF", "NPS", "Gold", "Gold ETF or fund", "Shares and equity ETFs"] as const;
export type OtherKind = (typeof OTHER_KINDS)[number];

export const CRYPTO_VENUES = ["Indian exchange", "Offshore exchange", "Self-custody wallet"] as const;
export type CryptoVenue = (typeof CRYPTO_VENUES)[number];

export const TAX_SLABS = [0, 5, 10, 15, 20, 25, 30] as const;

/** ISO calendar date, YYYY-MM-DD. */
export type IsoDate = string;

/** Day the figures were last typed in, set on save. Absent on samples and imports. */
interface Entered { enteredOn?: IsoDate }

export interface BankHolding extends Entered {
  id: string;
  bucket: "bank";
  bankName: string;
  schemeType: BankSchemeType;
  /** FD/SGB: amount invested. RD: monthly instalment. PPF/Savings: balance on `startDate`. */
  principal: number;
  ratePct: number;
  startDate: IsoDate;
  /** Not applicable to Savings. */
  maturityDate: IsoDate | null;
  /** null = use the investor's slab from settings. */
  taxSlabPct: number | null;
  /** SGB only: today's market value as entered by the user. */
  currentValue: number | null;
  /** SGB only: allotted at original issue (decides the maturity tax exemption). */
  originalSubscriber: boolean;
}

export interface MutualFundHolding extends Entered {
  id: string;
  bucket: "mutualFund";
  schemeName: string;
  amfiCode: string | null;
  category: MfCategory;
  invested: number;
  /** Used as is when there is no NAV or no unit count. */
  currentValue: number;
  /** With units, value = units x latest NAV. */
  units: number | null;
  /** The form asks for months held; storing a date keeps the period correct over time. */
  purchaseDate: IsoDate;
}

export interface CryptoHolding extends Entered {
  id: string;
  bucket: "crypto";
  symbol: string;
  /** CoinGecko id, for tokens outside the short built-in list. */
  coinId: string | null;
  quantity: number;
  buyPrice: number;
  buyCurrency: "INR" | "USDT";
  venue: CryptoVenue;
  purchaseDate: IsoDate;
}

export interface InsuranceHolding extends Entered {
  id: string;
  bucket: "insurance";
  policyName: string;
  policyType: PolicyType;
  annualPremium: number;
  /** Number of yearly premiums in total. */
  premiumYears: number;
  startDate: IsoDate;
  maturityDate: IsoDate;
  /** All payouts the policy is expected to make, from its benefit illustration. */
  maturityAmount: number;
  sumAssured: number;
  /** What the insurer would pay today. */
  surrenderValue: number;
}

export const GOLD_PURITIES = [24, 22, 18] as const;
export type GoldPurity = (typeof GOLD_PURITIES)[number];

export interface OtherHolding extends Entered {
  id: string;
  bucket: "other";
  kind: OtherKind;
  name: string;
  invested: number;
  currentValue: number;
  /** EPF and NPS only: contributions vary, so growth cannot be worked out from two amounts. */
  ratePct: number | null;
  /** Physical gold only: with grams, value = grams x purity x the international gold price. */
  grams?: number | null;
  purity?: GoldPurity;
  purchaseDate: IsoDate;
}

export type Holding = BankHolding | MutualFundHolding | CryptoHolding | InsuranceHolding | OtherHolding;

export interface Settings {
  taxSlabPct: number;
  inflationPct: number;
  /** Adds the 4% health and education cess on top of every tax rate. */
  includeCess: boolean;
}

export interface Portfolio {
  version: 1;
  settings: Settings;
  holdings: Holding[];
}

/** daily = from the file a scheduled GitHub job saves beside the site. */
export type PriceSource = "live" | "daily" | "stale" | "sample" | "unavailable";

export interface PriceQuote {
  price: number | null;
  source: PriceSource;
  /** NAV date for funds, fetch time for crypto. */
  asOf: string | null;
  /** Move since the last published price: 24 hours for tokens, one working day for NAVs and gold. */
  changePct?: number | null;
}

export interface PriceBook {
  /** Keyed by upper-case token symbol, in INR. Always includes USDT. */
  crypto: Record<string, PriceQuote>;
  /** Keyed by AMFI scheme code. */
  nav: Record<string, PriceQuote>;
  /** One gram of 24K gold in INR, international price without Indian duty or GST. */
  gold?: PriceQuote;
  /** One US dollar in INR. */
  usdInr?: PriceQuote;
  fetchedAt: string | null;
}

export type RiskRating = "Low" | "Moderate" | "High" | "Very High";
export type LiquidityCode = "instant" | "t2" | "locked";
export type ValuationSource = PriceSource | "accrued" | "entered";

export interface HoldingValuation {
  id: string;
  bucket: BucketId;
  label: string;
  subType: string;
  invested: number;
  value: number;
  weightPct: number;
  preTaxPct: number;
  postTaxPct: number;
  realPct: number;
  /** false when held under 12 months: the figure is an absolute return, not a CAGR. */
  annualised: boolean;
  taxIfRealised: number;
  liquidity: LiquidityCode;
  liquidityLabel: string;
  protection: string;
  risk: RiskRating;
  notes: string[];
  valuedBy: ValuationSource;
  /** Change in value since the last published price. null when the value does not follow one. */
  dayChangeInr: number | null;
}

export interface BucketSummary {
  bucket: BucketId;
  count: number;
  invested: number;
  value: number;
  weightPct: number;
  preTaxPct: number;
  postTaxPct: number;
  realPct: number;
  taxIfRealised: number;
  /** Share of this bucket, %, by liquidity type. */
  liquidityPct: Record<LiquidityCode, number>;
  risk: RiskRating;
}

/** Portfolio-level figures that the risk checks and caution cards are built from. */
export interface PortfolioMetrics {
  taxSlabPct: number;
  inflationPct: number;
  totalValueInr: number;
  preTaxYieldPct: number;
  postTaxYieldPct: number;
  realReturnPct: number;
  riskScore: number;
  lockedPct: number;
  bankPct: number;
  mutualFundPct: number;
  cryptoAllocationPct: number;
  liquidEmergencyPct: number;
  singleAssetConcentrationPct: number;
  /** null when there are no FDs or RDs. */
  fdPreTaxYieldPct: number | null;
  fdPostTaxYieldPct: number | null;
  fdPostTaxRealReturn: number | null;
  uninsuredDepositsInr: number;
  overlappingFundCount: number;
  equityShortTermPct: number;
  cryptoUnrealisedGainInr: number;
  cryptoUnrealisedLossInr: number;
  cryptoTaxIfSoldInr: number;
  cryptoTdsIfSoldInr: number;
}

export const FLAG_IDS = [
  "cryptoVolatility",
  "liquidityCrunch",
  "inflationErosion",
  "concentration",
  "uninsuredDeposits",
  "fundOverlap",
] as const;
export type FlagId = (typeof FLAG_IDS)[number];
export type Severity = "high" | "medium" | "low";

export interface RiskFlag {
  id: FlagId;
  triggered: boolean;
  severity: Severity;
}

export interface PortfolioAnalysis {
  holdings: HoldingValuation[];
  buckets: BucketSummary[];
  metrics: PortfolioMetrics;
  flags: RiskFlag[];
  /** Sum of the known daily moves. null when nothing held has one. */
  day: { changeInr: number; count: number } | null;
  riskRating: RiskRating;
}

export interface CautionCard {
  flagId: FlagId | "none";
  severity: Severity;
  title: string;
  cautionExplanation: string;
  taxAndLiquidityNote: string;
  questionsToConsider: string[];
}
