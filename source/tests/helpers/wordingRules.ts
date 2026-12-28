/**
 * Wording rules for caution text: no advice, no predictions, no product names,
 * no figure that is not in the data. The unit tests run every card through these.
 */
import type { CautionCard, PortfolioMetrics } from "@/lib/types";

const ACTION = "(?:buy|buying|sell|selling|switch|switching|invest|investing|redeem|redeeming|exit|exiting|move|moving|shift|shifting|reduce|reducing|increase|increasing|trim|trimming|rebalance|rebalancing|diversify|diversifying|allocate|allocating|book|booking|accumulate|add|adding|hold|holding|open|opening)";

export const ADVICE: RegExp[] = [
  new RegExp(`\\b(?:you should|you must|you need to|you ought to|we recommend|i recommend|we suggest|i suggest|i'd suggest|it is time to|it's time to|it is advisable|better to|best to|consider|advised to|try to|aim to|make sure to)\\b[^.?!]{0,60}\\b${ACTION}\\b`, "i"),
  new RegExp(`(?:^|[.!?:]\\s+|\\n\\s*(?:[-*]\\s*)?)(?:please\\s+)?(?:buy|sell|switch|invest|redeem|exit|move|shift|reduce|increase|trim|rebalance|diversify|allocate|book|accumulate)\\s+(?:your|the|some|a|an|more|into|in|to|from|out|all|part|any|this|these|crypto|gold|equity|funds?|deposits?)\\b`, "i"),
];

export const PREDICTION: RegExp[] = [
  /\b(?:will|shall|is going to|are going to|is likely to|are likely to|is expected to|are expected to|is set to|are set to|guaranteed to|bound to)\b[^.?!]{0,30}\b(?:rise|grow|outperform|underperform|double|triple|fall|crash|recover|rally|appreciate|deliver|generate)\b/i,
  /\b(?:guaranteed|assured|risk-free) returns?\b/i,
  /\btarget price\b/i,
];

/** Caution text never names a bank, fund, token or platform. */
const NAMED_PRODUCT =
  /\b(?:bitcoin|btc|ethereum|solana|dogecoin|cardano|ripple|xrp|tether|usdt|usdc|coinbase|binance|wazirx|coindcx|coinswitch|zebpay|hdfc|icici|sbi|state bank of india|axis|kotak|canara|punjab national|bank of baroda|idfc|indusind|parag parikh|ppfas|nippon|mirae|quant|motilal|zerodha|groww|kuvera|nifty ?50|sensex)\b/i;

const PERCENT = /(-?\d[\d,]*(?:\.\d+)?)\s*(?:%|per ?cent\b|percentage points?\b)/gi;
const RUPEES = /(?:₹|\brs\.?\s*|\binr\s*)\s*(-?\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l|crores?|cr|k|thousand)?(?![a-z\d])/gi;

/** Statutory and threshold figures that may be quoted without being in the metrics. */
const KNOWN_PCT = [0, 1, 4, 12.5, 15, 20, 30, 31.2, 35, 50, 100];
const KNOWN_INR = [500_000, 125_000];

const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, l: 1e5, lakh: 1e5, lac: 1e5, cr: 1e7, crore: 1e7 };
const decimals = (s: string) => (s.split(".")[1] ?? "").length;
const toNumber = (s: string) => Number(s.replace(/,/g, ""));

/** True when the quoted figure equals an allowed figure rounded to the digits shown. */
const matches = (shown: number, digits: number, unit: number, allowed: readonly number[]) =>
  allowed.some((a) => Math.abs(Math.abs(shown) - Math.abs(a) / unit) <= 0.5 * 10 ** -digits + 1e-9);

export function ungroundedFigures(text: string, m: PortfolioMetrics): string[] {
  const pct: number[] = [...KNOWN_PCT];
  const inr: number[] = [...KNOWN_INR];
  for (const [k, v] of Object.entries(m) as [string, number | null][]) {
    if (v !== null && k !== "overlappingFundCount") (k.endsWith("Inr") ? inr : pct).push(v);
  }
  const bad: string[] = [];
  const clean = text.replace(/\u2212/g, "-");
  for (const x of clean.matchAll(PERCENT)) if (!matches(toNumber(x[1]), decimals(x[1]), 1, pct)) bad.push(x[0].trim());
  for (const x of clean.matchAll(RUPEES)) {
    const unit = SCALE[(x[2] ?? "").toLowerCase().replace(/s$/, "")] ?? 1;
    if (!matches(toNumber(x[1]), decimals(x[1]), unit, inr)) bad.push(x[0].trim());
  }
  return bad;
}

export function violations(text: string, m: PortfolioMetrics): string[] {
  const out: string[] = [];
  if (ADVICE.some((r) => r.test(text))) out.push("advice");
  if (PREDICTION.some((r) => r.test(text))) out.push("prediction");
  if (NAMED_PRODUCT.test(text)) out.push("named product");
  if (ungroundedFigures(text, m).length) out.push("ungrounded figure");
  return out;
}

export const cardViolations = (c: CautionCard, m: PortfolioMetrics) => [
  ...new Set([c.title, c.cautionExplanation, c.taxAndLiquidityNote, ...c.questionsToConsider].flatMap((t) => violations(t, m))),
];
