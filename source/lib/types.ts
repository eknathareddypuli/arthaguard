/** Domain types. Storage-agnostic: the same shapes map 1:1 to db/schema.sql. */

export const BUCKET_IDS = ["bank", "mutualFund", "crypto", "insurance", "other"] as const;
export type BucketId = (typeof BUCKET_IDS)[number];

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

/** Whose money it is. Tax slabs, the ₹1.25L exemption and deposit insurance all apply per person. */
export const OWNERS = ["Self", "Spouse", "Mother", "Father", "Child"] as const;
export type Owner = (typeof OWNERS)[number];

export const SECTORS = [
  "Not set", "Banks and finance", "IT and software", "Oil, gas and power", "Consumer goods", "Healthcare", "Automobiles",
  "Metals and mining", "Construction and property", "Telecom and media", "Chemicals", "Industrials and defence", "Services and retail", "ETF or index fund",
] as const;
export type Sector = (typeof SECTORS)[number];

interface Entered {
  /** Day the figures were last typed in, set on save. Absent on samples and imports. */
  enteredOn?: IsoDate;
  /** Absent means Self. */
  owner?: Owner;
}

/** A monthly plan. `countedTo` is the day the invested amount and units were true, so later instalments are not half counted. */
export interface Sip { monthly: number; endDate: IsoDate | null; countedTo: IsoDate; /** Units bought on each date, when they were worked out from past NAVs. */ lots?: number[] }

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
  /** The form asks for months held; storing a date keeps the period correct over time. For a SIP, the first instalment. */
  purchaseDate: IsoDate;
  sip?: Sip;
  /** Units still held from each purchase, read from a fund statement. */
  lots?: { date: IsoDate; units: number; cost: number }[];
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
  /** Shares and ETFs: invested = quantity x buyPrice, value = quantity x lastPrice, both kept in step on save. */
  quantity?: number;
  buyPrice?: number;
  lastPrice?: number;
  /** Day of lastPrice. */
  priceOn?: IsoDate;
  sector?: Sector;
  /** Shares in the company the person works for. */
  employer?: boolean;
  /** The buy date came from an import, where the file had none. */
  dateGuessed?: boolean;
  purchaseDate: IsoDate;
}

export type Holding = BankHolding | MutualFundHolding | CryptoHolding | InsuranceHolding | OtherHolding;

export interface Settings {
  taxSlabPct: number;
  inflationPct: number;
  /** Adds the 4% health and education cess on top of every tax rate. */
  includeCess: boolean;
  /** Slabs of other family members. Anyone missing uses taxSlabPct. */
  slabs?: Partial<Record<Owner, number>>;
}

export const LOAN_KINDS = ["Home loan", "Car loan", "Personal loan", "Gold loan", "Education loan", "Loan against FD", "Credit card", "Other loan"] as const;
export type LoanKind = (typeof LOAN_KINDS)[number];
export interface Loan {
  id: string; kind: LoanKind; name: string;
  /** Owed on `asOf`. Rolled forward from there with the rate and EMI. */
  outstanding: number; asOf: IsoDate; ratePct: number; emi: number; owner?: Owner;
  /** Borrowed at the start, for the share repaid. */
  first?: number;
}

/** costToday is what the goal would cost now; inflation is added from there. */
export interface Goal { id: string; name: string; date: IsoDate; costToday: number; saved: number; /** Holdings set aside for it, and how much of each. `saved` is anything on top. */ links?: { id: string; pct: number }[] }

export const SALE_KINDS = ["Shares or equity fund", "Debt fund", "Hybrid fund", "Gold fund, gold ETF or SGB", "Gold jewellery or coins", "Crypto"] as const;
export type SaleKind = (typeof SALE_KINDS)[number];
/** One line of a sale. A sale that covers old and new purchases becomes two, because they are taxed apart. */
export interface Sale {
  id: string; kind: SaleKind; name: string; owner?: Owner;
  on: IsoDate; boughtOn: IsoDate; cost: number; proceeds: number;
  /** TDS cut by the exchange. Crypto only. */
  tds?: number;
  /** Purchases joined into this line. boughtOn is the first of them. */
  lots?: number;
  /** Set when it was taken off a listed holding, so the monthly records can tell a gain from money taken out. */
  tookOff?: { bucket: BucketId; on: IsoDate };
}

export const MIX_CLASSES = ["shares", "debt", "gold", "crypto"] as const;
export type MixClass = (typeof MIX_CLASSES)[number];

export interface Snapshot { month: string; on: IsoDate; value: number; invested: number; owed: number; buckets: { bucket: BucketId; value: number; invested: number }[]; /** Cautions above "worth knowing" on that day, by id. */ flags?: string[] }

export type FixState = "look" | "done" | "accept";

export interface Portfolio {
  version: 1;
  settings: Settings;
  holdings: Holding[];
  loans?: Loan[];
  goals?: Goal[];
  /** Household spending in a normal month, EMIs included. */
  monthlyExpenses?: number;
  /** One a month, oldest first. */
  history?: Snapshot[];
  /** Growth rates are the visitor's own guesses, after tax. */
  retirement?: { have: number; save: number; years: number; spend: number; before: number; after: number };
  cover?: { life: number; years: number };
  /** Figures for one tax year, named by its first calendar year. */
  advanceTax?: { year: number; short: number; long: number; crypto: number; other: number; tds: number; paid: number; senior: boolean; dividends?: number };
  sales?: Sale[];
  /** Losses from earlier tax years, for the year named. */
  oldLosses?: { year: number; short: number; long: number };
  /** The split the visitor chose, in per cent. */
  target?: Record<MixClass, number>;
  buckets?: { money: number; spend: number; first: number; second: number; g1: number; g2: number };
  /** Where the papers are, by holding or loan id. For the family file. */
  where?: Record<string, string>;
  /** Household spending typed once a month, oldest first. */
  spends?: { month: string; amount: number }[];
  /** The visit before this one. */
  lastVisit?: { on: IsoDate; value: number; flags: string[] };
  /** Last month whose note was opened. */
  noteSeen?: string;
  /** What the visitor decided about a caution, by its id. */
  fixes?: Record<string, { state: FixState; on: IsoDate }>;
  /** Ticks on a life event checklist. */
  events?: Record<string, string[]>;
  changedOn?: IsoDate;
  exportedOn?: IsoDate;
  /** Backup reminder put off until this day. */
  remindAfter?: IsoDate;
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
