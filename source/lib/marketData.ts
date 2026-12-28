/** Fund search, fund history and the crypto list, fetched by the visitor's browser without a key. */
import { addMonths, todayInIndia, yearsBetween } from "./dates";
import { navUrl, PRICE_URLS } from "./prices";
import type { IsoDate, MfCategory } from "./types";
import type { PastTax } from "./compare";

const TTL = 10 * 60_000;
const memory = new Map<string, { at: number; job: Promise<unknown> }>();

/** Failed calls are forgotten so the visitor can try again. */
function getJson<T>(url: string): Promise<T> {
  const hit = memory.get(url);
  if (hit && Date.now() - hit.at < TTL) return hit.job as Promise<T>;
  const job = fetch(url, { signal: AbortSignal.timeout(20_000), referrerPolicy: "no-referrer" }).then((r) => {
    if (r.status === 429) throw new Error("Too many requests from this network. Wait a minute and try again.");
    if (!r.ok) throw new Error("The price service did not answer. Try again in a minute.");
    return r.json() as Promise<T>;
  });
  memory.set(url, { at: Date.now(), job });
  job.catch(() => memory.delete(url));
  return job;
}

export const errorText = (e: unknown) =>
  e instanceof Error && /^(Too many|The price|No )/.test(e.message) ? e.message : "The data could not be loaded. Check the connection and try again.";

/* ---------- funds ---------- */

export interface FundHit { schemeCode: number; schemeName: string }

export async function searchFunds(query: string): Promise<FundHit[]> {
  const hits = await getJson<FundHit[]>(`${PRICE_URLS.nav}/mf/search?q=${encodeURIComponent(query.trim())}`);
  if (!Array.isArray(hits)) return [];
  // Direct growth plans first: they show the fund's own result without commission or payouts.
  const rank = (n: string) => (/direct/i.test(n) ? 0 : 2) + (/growth/i.test(n) ? 0 : 1);
  return hits.filter((h) => /^\d{5,6}$/.test(String(h.schemeCode))).sort((a, b) => rank(a.schemeName) - rank(b.schemeName) || a.schemeName.localeCompare(b.schemeName));
}

export interface NavPoint { date: IsoDate; nav: number }
export interface FundHistory { code: string; name: string; category: string; points: NavPoint[] }

interface RawHistory { meta?: { scheme_name?: string; scheme_category?: string }; data?: { date: string; nav: string }[] }

export function parseHistory(code: string, raw: RawHistory): FundHistory {
  const points = (raw.data ?? [])
    .map((d) => ({ date: d.date.split("-").reverse().join("-"), nav: Number(d.nav) }))
    .filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.date) && Number.isFinite(p.nav) && p.nav > 0)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!points.length) throw new Error("No NAV history was found for this fund.");
  return { code, name: raw.meta?.scheme_name ?? `Scheme ${code}`, category: raw.meta?.scheme_category ?? "", points };
}
export const fundHistory = async (code: string) => parseHistory(code, await getJson<RawHistory>(navUrl(code, "1990-01-01", todayInIndia())));

/** Last NAV on or before a date, if the fund existed and was priced within the ten days before it. */
export function navOn(h: FundHistory, date: IsoDate): number | null {
  let lo = 0;
  let hi = h.points.length - 1;
  if (h.points[0].date > date) return null;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (h.points[mid].date <= date) lo = mid;
    else hi = mid - 1;
  }
  return yearsBetween(h.points[lo].date, date) * 365.25 <= 10 ? h.points[lo].nav : null;
}

export interface FundStats { latest: NavPoint; y1: number | null; y3: number | null; y5: number | null; worstFallPct: number; since: IsoDate }

export function fundStats(h: FundHistory): FundStats {
  const latest = h.points[h.points.length - 1];
  const past = (y: number) => {
    const start = navOn(h, addMonths(latest.date, -12 * y));
    return start === null ? null : ((latest.nav / start) ** (1 / y) - 1) * 100;
  };
  const from = addMonths(latest.date, -60);
  const window = h.points.filter((p) => p.date >= from);
  let peak = 0;
  let worst = 0;
  for (const p of window) {
    peak = Math.max(peak, p.nav);
    worst = Math.min(worst, p.nav / peak - 1);
  }
  return { latest, y1: past(1), y3: past(3), y5: past(5), worstFallPct: worst * 100, since: window[0].date };
}

/** Best guess from the official category name; the visitor can change it in the form. */
export function categoryOf(official: string, name: string): { category: MfCategory; tax: PastTax } {
  const t = `${official} ${name}`.toLowerCase();
  if (/gold|silver/.test(t)) return { category: "Other Hybrid", tax: "gold" };
  if (/debt scheme|income|liquid|overnight|gilt|bond|money market|duration|floater|sdl|g-sec/.test(t)) return { category: "Debt", tax: "debt" };
  if (/hybrid|balanced|arbitrage|equity savings|multi asset/.test(t)) {
    return /conservative|multi asset/.test(t) ? { category: "Other Hybrid", tax: "debt" } : { category: "Equity Hybrid", tax: "equity" };
  }
  if (/small ?cap/.test(t)) return { category: "Small Cap", tax: "equity" };
  if (/mid ?cap/.test(t) && !/large/.test(t)) return { category: "Mid Cap", tax: "equity" };
  if (/large ?cap|index|nifty|sensex|bluechip/.test(t)) return { category: "Large Cap", tax: "equity" };
  return { category: "Flexi Cap", tax: "equity" };
}

/* ---------- crypto ---------- */

export interface Coin { id: string; symbol: string; name: string; rank: number; price: number; marketCap: number; change1d: number | null; change1y: number | null; fromPeakPct: number | null }
interface RawCoin { id: string; symbol: string; name: string; market_cap_rank: number | null; current_price: number | null; market_cap: number | null; ath_change_percentage: number | null; price_change_percentage_24h?: number | null; price_change_percentage_1y_in_currency?: number | null }

export async function topCoins(): Promise<Coin[]> {
  const raw = await getJson<RawCoin[]>(`${PRICE_URLS.crypto}/coins/markets?vs_currency=inr&order=market_cap_desc&per_page=250&page=1&price_change_percentage=1y`);
  return raw.filter((c) => c.current_price).map((c, i) => ({
    id: c.id, symbol: c.symbol.toUpperCase(), name: c.name, rank: c.market_cap_rank ?? i + 1, price: c.current_price!, marketCap: c.market_cap ?? 0,
    change1d: c.price_change_percentage_24h ?? null, change1y: c.price_change_percentage_1y_in_currency ?? null, fromPeakPct: c.ath_change_percentage,
  }));
}
