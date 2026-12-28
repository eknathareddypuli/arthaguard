/** What a fund did in the past, from its own NAVs. Nothing here says what comes next. */
import { addMonths, daysBetween, yearsBetween } from "./dates";
import { navOn, type FundHistory, type NavPoint } from "./marketData";
import { lotsReturnPct } from "./mathEngine";
import type { IsoDate, MfCategory } from "./types";

/** Index funds stand in for the index, because index data itself is not free. Yardsticks only. */
export const YARDSTICKS = [
  { id: "n50", label: "Nifty 50", what: "the 50 largest companies", code: "120716", fund: "UTI Nifty 50 Index Fund, direct plan" },
  { id: "n500", label: "Nifty 500", what: "500 large, mid and small companies", code: "147625", fund: "Motilal Oswal Nifty 500 Index Fund, direct plan" },
  { id: "m150", label: "Nifty Midcap 150", what: "150 mid-size companies", code: "147622", fund: "Motilal Oswal Nifty Midcap 150 Index Fund, direct plan" },
  { id: "s250", label: "Nifty Smallcap 250", what: "250 small companies", code: "147623", fund: "Motilal Oswal Nifty Smallcap 250 Index Fund, direct plan" },
] as const;
export const yardstickFor = (c: MfCategory) => (c === "Mid Cap" ? "m150" : c === "Small Cap" ? "s250" : c === "Flexi Cap" ? "n500" : "n50");

/** Payout plans lose NAV each time they pay, so their NAV alone does not show the return. */
export const paysOut = (name: string) => /idcw|dividend|payout|income distribution/i.test(name);

export interface Buy { date: IsoDate; amount: number }
export interface Grown { value: number; yearlyPct: number | null; on: IsoDate }
const firstOnOrAfter = (h: FundHistory, d: IsoDate) => { const p = h.points.find((x) => x.date >= d); return p && daysBetween(d, p.date) <= 10 ? p.nav : navOn(h, d); };

/** The same purchases made in this fund. Null if it did not exist for the first of them. */
export function grow(h: FundHistory, buys: readonly Buy[], on: IsoDate): Grown | null {
  const end = navOn(h, on);
  if (!end) return null;
  let units = 0;
  for (const b of buys) { const nav = firstOnOrAfter(h, b.date); if (!nav) return null; units += b.amount / nav; }
  const value = units * end;
  const first = buys.reduce((d, b) => (b.date < d ? b.date : d), on);
  return { value, on, yearlyPct: yearsBetween(first, on) >= 1 ? lotsReturnPct(buys.map((b) => ({ date: b.date, invested: b.amount })), value, on) : null };
}
/** Last day on which both have a NAV. */
export const lastShared = (a: FundHistory, b: FundHistory): IsoDate => { const [x, y] = [a.points[a.points.length - 1].date, b.points[b.points.length - 1].date]; return x < y ? x : y; };

export interface Rolling { points: { date: IsoDate; pct: number }[]; best: { date: IsoDate; pct: number }; worst: { date: IsoDate; pct: number }; middle: number; lostShare: number; latest: number }
/** Yearly return over every window of this length, one reading a week. `date` is the end of the window. */
export function rolling(h: FundHistory, years: number): Rolling | null {
  const out: Rolling["points"] = [];
  let next = "";
  for (const p of h.points) {
    if (p.date < next) continue;
    const start = navOn(h, addMonths(p.date, -12 * years));
    if (!start) continue;
    out.push({ date: p.date, pct: ((p.nav / start) ** (1 / years) - 1) * 100 });
    next = new Date(Date.parse(p.date) + 7 * 86_400_000).toISOString().slice(0, 10);
  }
  if (out.length < 26) return null; // under half a year of readings says little
  const sorted = [...out].sort((a, b) => a.pct - b.pct);
  return { points: out, best: sorted[sorted.length - 1], worst: sorted[0], middle: sorted[Math.floor(sorted.length / 2)].pct, lostShare: (out.filter((x) => x.pct < 0).length / out.length) * 100, latest: out[out.length - 1].pct };
}

export interface Fall { peak: NavPoint; low: NavPoint; depthPct: number; back: IsoDate | null; downDays: number; backDays: number }
/** Each fall from a high to the next time that high was passed, deepest first. */
export function falls(h: FundHistory, atLeastPct = 5): Fall[] {
  const last = h.points[h.points.length - 1].date;
  const out: Fall[] = [];
  let peak = h.points[0];
  let low = peak;
  const close = (back: IsoDate | null) => {
    const depthPct = (1 - low.nav / peak.nav) * 100;
    if (depthPct >= atLeastPct) out.push({ peak, low, depthPct, back, downDays: daysBetween(peak.date, low.date), backDays: daysBetween(low.date, back ?? last) });
  };
  for (const p of h.points) {
    if (p.nav >= peak.nav) { close(p.date); peak = p; low = p; }
    else if (p.nav < low.nav) low = p;
  }
  close(null);
  return out.sort((a, b) => b.depthPct - a.depthPct);
}
/** Distance below the last high, one reading a week, for the chart. */
export function underwater(h: FundHistory): { date: IsoDate; pct: number }[] {
  let peak = 0;
  let next = "";
  const out: { date: IsoDate; pct: number }[] = [];
  for (const p of h.points) { peak = Math.max(peak, p.nav); if (p.date >= next) { out.push({ date: p.date, pct: (p.nav / peak - 1) * 100 }); next = new Date(Date.parse(p.date) + 7 * 86_400_000).toISOString().slice(0, 10); } }
  return out;
}

/* ---------- regular and direct ---------- */

const words = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w && !["regular", "direct", "plan", "option", "growth", "fund", "scheme", "the", "gr"].includes(w));
export const isDirect = (name: string) => /\bdirect\b/i.test(name);
/** Words to search by: the scheme's own name, without its plan or option. */
export const baseName = (name: string) => name.replace(/\([^)]*\)/g, " ").split(/\s[-–]\s|-(?=\s?(?:direct|regular|growth))/i)[0].replace(/\b(regular|direct|plan|growth|option)\b/gi, " ").replace(/\s+/g, " ").trim();
/** The same scheme's other plan. Only an exact match of every remaining word counts. */
export function twin<T extends { schemeName: string }>(name: string, hits: readonly T[]): T | null {
  const mine = words(name).sort().join(" ");
  return hits.find((x) => isDirect(x.schemeName) !== isDirect(name) && !paysOut(x.schemeName) && !/bonus|segregated|institutional/i.test(x.schemeName) && words(x.schemeName).sort().join(" ") === mine) ?? null;
}

export interface Commission { regular: Grown; direct: Grown; cost: number; yearlyGapPct: number | null }
export function commission(regular: FundHistory, direct: FundHistory, buys: readonly Buy[]): Commission | null {
  const on = lastShared(regular, direct);
  const [r, d] = [grow(regular, buys, on), grow(direct, buys, on)];
  if (!r || !d) return null;
  // The gap over the last three years, or as long as both have run, is the running cost.
  const from = addMonths(on, -36);
  const start = regular.points[0].date > from || direct.points[0].date > from ? (regular.points[0].date > direct.points[0].date ? regular.points[0].date : direct.points[0].date) : from;
  const years = yearsBetween(start, on);
  const pct = (h: FundHistory) => { const a = navOn(h, start); const b = navOn(h, on); return a && b ? ((b / a) ** (1 / years) - 1) * 100 : null; };
  const [pr, pd] = [pct(regular), pct(direct)];
  return { regular: r, direct: d, cost: d.value - r.value, yearlyGapPct: years >= 0.5 && pr !== null && pd !== null ? pd - pr : null };
}
