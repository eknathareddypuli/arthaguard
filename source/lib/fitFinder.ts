/** Matches kinds of investment to a person's answers with fixed rules. It ranks types, never products. */
import { ASSET_TYPES, postTaxRate, type AssetType, type Goal } from "./catalog";
import { formatPct } from "./format";
import type { RiskRating, Settings } from "./types";

export type Comfort = "none" | "some" | "high";
export interface Answers { goal: Goal; years: number; comfort: Comfort; age: number; girlUnder10: boolean; salaried: boolean }

export interface Fit { type: AssetType; reasons: string[]; cautions: string[]; postTaxPct: number | null }
export interface RuledOut { type: AssetType; reason: string }

export const GOALS: Record<Goal, string> = {
  emergency: "Emergency money", short: "A planned expense", income: "Regular income",
  growth: "Long-term growth", child: "A child's future", retirement: "Retirement",
};
export const COMFORT: Record<Comfort, string> = {
  none: "I cannot accept any loss", some: "Some ups and downs are fine", high: "I can sit through big falls",
};

const RANK: Record<RiskRating, number> = { Low: 0, Moderate: 1, High: 2, "Very High": 3 };
const years = (n: number) => `${n} year${n === 1 ? "" : "s"}`;

/** NPS and EPF open by age, not after a set number of years. */
export function lockYearsFor(t: AssetType, age: number): number {
  if (t.id === "nps") return Math.min(15, Math.max(3, 60 - age));
  if (t.id === "epf") return Math.max(0, 58 - age);
  return t.lockYears;
}

function ruleOut(t: AssetType, a: Answers): string | null {
  if (t.who && !t.who.ok(a)) return `${t.who.text}.`;
  if (a.goal === "emergency" && !t.goals.includes("emergency")) {
    return t.risk !== "Low" ? "Its value may be down on the day you need it." : "The money cannot be reached in a day or two without a cost.";
  }
  if (lockYearsFor(t, a.age) > a.years) return `Locked for ${years(lockYearsFor(t, a.age))}, but you need the money in ${a.years}.`;
  if (a.comfort === "none" && t.risk !== "Low") return "It can lose value, and you chose no loss.";
  if (a.comfort === "some" && RANK[t.risk] > RANK.High) return "Its falls are larger than the ups and downs you accept.";
  if (t.minYears > a.years) return `Its ups and downs need about ${years(t.minYears)} to even out, and you have ${a.years}.`;
  if (!t.goals.includes(a.goal)) return `It is built for other goals than ${GOALS[a.goal].toLowerCase()}.`;
  return null;
}

export function findFits(a: Answers, s: Settings): { fits: Fit[]; out: RuledOut[] } {
  const fits: (Fit & { score: number })[] = [];
  const out: RuledOut[] = [];
  for (const t of ASSET_TYPES) {
    const reason = ruleOut(t, a);
    if (reason) { out.push({ type: t, reason }); continue; }
    const post = postTaxRate(t, a.years, s);
    const reasons: string[] = [];
    const cautions: string[] = [];
    let score = 0;
    const add = (points: number, text: string) => { score += points; reasons.push(text); };
    add(0, `Made for this goal: ${GOALS[a.goal].toLowerCase()}`);
    if (lockYearsFor(t, a.age) === 0) add(1, "The money stays reachable");
    else add(1, `Its lock-in ends within your ${years(a.years)}`);
    if (t.protection.startsWith("Government")) add(1, "Backed by the government");
    if (post !== null) {
      if (post > s.inflationPct) add(2, `${formatPct(post)} after tax, above your ${formatPct(s.inflationPct)} inflation`);
      else {
        cautions.push(`${formatPct(post)} after tax does not beat your ${formatPct(s.inflationPct)} inflation`);
        // Losing to inflation matters most when the money is meant to grow for years.
        if (a.goal === "growth" || a.goal === "child" || a.goal === "retirement") score -= 1;
      }
      if (t.tax === "free") add(1, "Interest is tax-free");
    } else if (a.goal === "emergency" || a.goal === "short") { score += 1; cautions.push("The return moves with the market and is not fixed"); }
    else {
      // Willingness to sit through falls is the only thing that lifts market-linked types.
      score += a.comfort === "high" ? 4 - RANK[t.risk] * 0.25 : 1;
      if (a.comfort !== "none") reasons.push("Within the ups and downs you accept");
      cautions.push("Not fixed: it can beat inflation over long periods, or fall behind it");
    }
    cautions.push(t.watch);
    fits.push({ type: t, reasons, cautions, postTaxPct: post, score });
  }
  fits.sort((x, y) => y.score - x.score || RANK[x.type.risk] - RANK[y.type.risk] || (y.postTaxPct ?? 0) - (x.postTaxPct ?? 0));
  return { fits: fits.map(({ type, reasons, cautions, postTaxPct }) => ({ type, reasons, cautions, postTaxPct })), out };
}
