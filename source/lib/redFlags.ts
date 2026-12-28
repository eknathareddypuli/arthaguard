/** Every caution in one list, and a plain score for how spread out the money is. */
import { ruleCards } from "./cautionRules";
import { holdingCautions } from "./cautions";
import { EMERGENCY_MONTHS, emergencyMonths, loanFacts } from "./money";
import { bankKey } from "./mathEngine";
import type { BucketId, Holding, IsoDate, Loan, PortfolioAnalysis, PriceBook, Settings, Severity } from "./types";

export interface RedFlag { id: string; severity: Severity; title: string; items: string[]; bucket?: BucketId; holdingId?: string }
const RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export function redFlags(x: { holdings: readonly Holding[]; loans: readonly Loan[]; monthly?: number; analysis: PortfolioAnalysis; settings: Settings; prices: PriceBook; today: IsoDate }): RedFlag[] {
  const { analysis, today } = x;
  const whole: RedFlag[] = ruleCards(analysis.flags, analysis.metrics).map((c) => ({ id: c.flagId, severity: c.severity, title: c.title, items: [c.cautionExplanation] }));
  if (x.monthly) {
    const months = emergencyMonths(analysis, x.monthly);
    if (months < EMERGENCY_MONTHS.thin) whole.push({ id: "months", severity: "high", title: "Ready money is thin", items: [`It covers ${months < 1 ? "less than 1 month" : `about ${months.toFixed(1)} months`} of spending.`] });
  }
  for (const l of x.loans) {
    const f = loanFacts(l, today);
    if (f.owed > 0 && f.monthsLeft === null && l.emi > 0) whole.push({ id: `l-${l.id}`, severity: "high", title: l.name, items: ["The EMI does not cover the interest, so this loan grows."] });
    else if (f.owed > 0 && l.kind === "Credit card") whole.push({ id: `l-${l.id}`, severity: "high", title: l.name, items: ["Unpaid card balances grow at one of the highest rates there is."] });
  }
  // Two deposits at one bank share a caution, so it is said once.
  const said = new Set<string>();
  const once = (t: string) => { if (said.has(t)) return false; said.add(t); return true; };
  const each: RedFlag[] = x.holdings.flatMap((h) => {
    const v = analysis.holdings.find((o) => o.id === h.id);
    const list = v ? holdingCautions(h, v, x) : [];
    if (!v || !list.length) return [];
    // One entry a holding and severity, so a single deposit does not fill the page.
    return (["high", "medium", "low"] as const).flatMap((severity) => { const items = list.filter((c) => c.severity === severity && (c.id !== "uninsured" && c.id !== "dicgc" || once(c.text))).map((c) => c.text); return items.length ? [{ id: `${h.id}-${severity}`, severity, title: h.bucket === "bank" ? `${v.label} ${v.subType}` : v.label, items, bucket: h.bucket, holdingId: h.id }] : []; });
  });
  return [...whole, ...each].sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}

export interface Spread { score: number; parts: { label: string; points: number; why: string }[] }
const effective = (shares: readonly number[]) => { const sq = shares.reduce((s, x) => s + x * x, 0); return sq > 0 ? 1 / sq : 0; };
/** Three equal parts. "Counts as" is how many equal-sized holdings would be this spread out. */
export function spreadScore(holdings: readonly Holding[], a: PortfolioAnalysis): Spread | null {
  const total = a.metrics.totalValueInr;
  if (!(total > 0) || holdings.length < 2) return null;
  const kinds = effective(a.buckets.filter((b) => b.value > 0).map((b) => b.value / total));
  const names = new Map<string, number>();
  for (const h of holdings) {
    const v = a.holdings.find((x) => x.id === h.id)?.value ?? 0;
    const key = h.bucket === "bank" ? `b|${bankKey(h)}` : h.bucket === "crypto" ? `c|${h.symbol}` : h.bucket === "mutualFund" ? `m|${h.schemeName}` : h.bucket === "insurance" ? `i|${h.policyName}` : `o|${h.kind}|${h.name.toLowerCase()}`;
    names.set(key, (names.get(key) ?? 0) + v / total);
  }
  const places = effective([...names.values()]);
  const top = Math.max(...names.values()) * 100;
  const part = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 100) / 3;
  const parts = [
    { label: "Across kinds", points: part((kinds - 1) / 2.5), why: `Your money counts as ${kinds.toFixed(1)} equal kinds of investment, out of 5.` },
    { label: "Across names", points: part((places - 1) / 9), why: `It counts as ${places.toFixed(1)} equal banks, funds, policies and other names.` },
    { label: "Largest name", points: part((50 - top) / 40), why: `The largest one holds ${top.toFixed(0)}% of everything.` },
  ];
  return { score: Math.round(parts.reduce((s, p) => s + p.points, 0)), parts };
}
