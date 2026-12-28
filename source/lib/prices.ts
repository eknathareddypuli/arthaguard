/**
 * Prices, fetched straight from the visitor's browser. No API key and no server.
 * Order of preference: fresh price, then the newer of the last known price and the daily file, then a stored price.
 */
import { addDays, todayInIndia } from "./dates";
import { FALLBACK_AS_OF, FALLBACK_CRYPTO_INR, FALLBACK_GOLD_GRAM, FALLBACK_NAV, FALLBACK_NAV_DATE, FALLBACK_USD_INR } from "./samplePortfolio";
import { TOKENS } from "./tokens";
import type { IsoDate, PriceBook, PriceQuote } from "./types";

export const PRICE_URLS = {
  crypto: "https://api.coingecko.com/api/v3",
  nav: "https://api.mfapi.in",
  gold: "https://xaus.com/api/v1",
  fx: "https://api.frankfurter.dev/v2",
  /** Written into the site's own repo by the scheduled job in .github/workflows. */
  daily: "data/latest.json",
};
/** mfapi lets other websites read NAVs only when a date range is given. Its /latest address is blocked in browsers. */
export const navUrl = (code: string, from: IsoDate, to: IsoDate) => `${PRICE_URLS.nav}/mf/${code}?startDate=${from}&endDate=${to}`;

const CRYPTO_TTL = 110_000; // the keyless limit is about 5 calls a minute per IP address
const GOLD_TTL = 10 * 60_000;
const SLOW_TTL = 3 * 60 * 60_000; // NAVs and exchange rates are published once a day
const RETRY_AFTER_FAILURE = 60_000;
const TIMEOUT = 8_000;
const KEY = "arthaguard:prices:v2";

interface Entry { price: number; asOf: string; expires: number; ch: number | null }
let cache: Map<string, Entry> | null = null;
const failedUntil = new Map<string, number>();
const inFlight = new Map<string, Promise<void>>();

/** Kept in localStorage so a reload shows the last known price and does not spend a request. */
function store(): Map<string, Entry> {
  if (cache) return cache;
  cache = new Map();
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(saved)) {
      for (const [k, e] of saved as [string, Entry][]) {
        if (typeof k === "string" && e?.price > 0 && typeof e.asOf === "string" && typeof e.expires === "number") cache.set(k, { ...e, ch: typeof e.ch === "number" ? e.ch : null });
      }
    }
  } catch { /* storage blocked or damaged: start empty */ }
  return cache;
}
function persist() {
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...store()]));
  } catch { /* prices still work for this visit */ }
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT), referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** One request at a time per key, and a pause after a failure. */
function refresh(key: string, load: () => Promise<void>): Promise<void> {
  if ((failedUntil.get(key) ?? 0) > Date.now()) return Promise.resolve();
  const running = inFlight.get(key);
  if (running) return running;
  const job = load()
    .then(persist)
    .catch(() => { failedUntil.set(key, Date.now() + RETRY_AFTER_FAILURE); })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}

const good = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
const change = (now: number, before: unknown) => (good(before) ? (now / before - 1) * 100 : null);
const put = (key: string, price: unknown, asOf: string, ttl: number, ch: unknown = null) => {
  if (good(price)) store().set(key, { price, asOf, expires: Date.now() + ttl, ch: typeof ch === "number" && Number.isFinite(ch) ? ch : null });
};
const fresh = (key: string) => (store().get(key)?.expires ?? 0) > Date.now();

/** A key is a built-in symbol (BTC) or a CoinGecko id (bitcoin). */
const coinIdOf = (key: string) => (Object.hasOwn(TOKENS, key) ? TOKENS[key] : key);
const validKey = (key: string) => Object.hasOwn(TOKENS, key) || /^[a-z0-9][a-z0-9._-]{0,99}$/.test(key);

async function loadCrypto(symbols: string[]) {
  const ids = symbols.map(coinIdOf).join(",");
  const data = (await getJson(`${PRICE_URLS.crypto}/simple/price?ids=${ids}&vs_currencies=inr&include_24hr_change=true&include_last_updated_at=true`)) as
    Record<string, { inr?: number; inr_24h_change?: number; last_updated_at?: number } | undefined>;
  for (const s of symbols) {
    const d = data[coinIdOf(s)];
    put(`crypto:${s}`, d?.inr, new Date(d?.last_updated_at ? d.last_updated_at * 1000 : Date.now()).toISOString(), CRYPTO_TTL, d?.inr_24h_change);
  }
}

/** "24-12-2026" to "2026-12-24". */
export const isoFromDmy = (s: string) => s.split("-").reverse().join("-");

async function loadNav(code: string) {
  const today = todayInIndia();
  const body = (await getJson(navUrl(code, addDays(today, -20), today))) as { data?: { date: string; nav: string }[] };
  const rows = (body.data ?? []).map((r) => ({ date: isoFromDmy(r.date), nav: Number(r.nav) })).filter((r) => good(r.nav)).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!rows.length) throw new Error("no NAV in response");
  put(`nav:${code}`, rows[0].nav, rows[0].date, SLOW_TTL, change(rows[0].nav, rows[1]?.nav));
}

async function loadGold() {
  const spot = (await getJson(`${PRICE_URLS.gold}/spot?currency=INR&unit=gram&compact=1`)) as { xau?: { price?: number; currency?: string; unit?: string }; spot_usd_oz?: number; price_as_of?: string };
  if (spot.xau?.currency !== "INR" || spot.xau.unit !== "gram") throw new Error("unexpected gold price format");
  // The daily move is measured in dollars, against the last close before this price. It is optional.
  let ch: number | null = null;
  try {
    const past = (await getJson(`${PRICE_URLS.gold}/history?days=7`)) as { points?: { d: string; c: number }[] };
    const at = (spot.price_as_of ?? new Date().toISOString()).slice(0, 10);
    const closes = (past.points ?? []).filter((p) => p.d < at && good(p.c));
    // At weekends the price repeats the last close, so compare with the close before it.
    const last = closes.at(-1);
    const same = last && spot.spot_usd_oz && Math.abs(spot.spot_usd_oz / last.c - 1) < 1e-5;
    if (spot.spot_usd_oz) ch = change(spot.spot_usd_oz, (same ? closes.at(-2) : last)?.c);
  } catch { /* price without its move */ }
  put("gold", spot.xau.price, spot.price_as_of ?? new Date().toISOString(), GOLD_TTL, ch);
}

async function loadFx() {
  const rows = (await getJson(`${PRICE_URLS.fx}/rates?base=USD&quotes=INR&from=${addDays(todayInIndia(), -7)}`)) as { date: string; quote: string; rate: number }[];
  const inr = rows.filter((r) => r.quote === "INR" && good(r.rate)).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!inr.length) throw new Error("no rate in response");
  put("usdInr", inr[0].rate, inr[0].date, SLOW_TTL, change(inr[0].rate, inr[1]?.rate));
}

/* ---------- the daily file ---------- */

type Saved = { price: number; prev?: number; asOf: string; ch?: number };
export interface DailyFile {
  updated: string;
  gold?: Saved;
  usdInr?: Saved;
  crypto?: Record<string, Saved>;
  /** NAV dates, newest first. Each fund points to one by position. */
  navDates?: string[];
  /** code: [NAV, previous NAV or 0, position in navDates] */
  nav?: Record<string, [number, number, number]>;
}
let daily: { at: number; job: Promise<DailyFile | null> } | null = null;

function dailyFile(): Promise<DailyFile | null> {
  if (daily && Date.now() - daily.at < 30 * 60_000) return daily.job;
  const job = getJson(PRICE_URLS.daily).then((d) => (d && typeof d === "object" ? (d as DailyFile) : null)).catch(() => null);
  daily = { at: Date.now(), job };
  return job;
}

export function fromDaily(d: DailyFile | null, key: string): Omit<Entry, "expires"> | null {
  if (!d) return null;
  const [kind, name] = key.split(/:(.*)/);
  if (kind === "nav") {
    const row = d.nav?.[name];
    const asOf = row && d.navDates?.[row[2]];
    return row && good(row[0]) && asOf ? { price: row[0], asOf, ch: change(row[0], row[1]) } : null;
  }
  const s = kind === "gold" ? d.gold : kind === "usdInr" ? d.usdInr : d.crypto?.[name];
  return s && good(s.price) && typeof s.asOf === "string" ? { price: s.price, asOf: s.asOf, ch: typeof s.ch === "number" ? s.ch : change(s.price, s.prev) } : null;
}

function quote(key: string, saved: DailyFile | null, fallback: number | undefined, fallbackAsOf: string): PriceQuote {
  const hit = store().get(key);
  if (hit && hit.expires > Date.now()) return { price: hit.price, asOf: hit.asOf, source: "live", changePct: hit.ch };
  const file = fromDaily(saved, key);
  if (file && (!hit || file.asOf > hit.asOf)) return { price: file.price, asOf: file.asOf, source: "daily", changePct: file.ch };
  if (hit) return { price: hit.price, asOf: hit.asOf, source: "stale", changePct: hit.ch };
  if (fallback) return { price: fallback, asOf: fallbackAsOf, source: "sample", changePct: null };
  return { price: null, asOf: null, source: "unavailable", changePct: null };
}

/** Shown in the market strip, so every visitor asks for them, whatever they own. */
const ALWAYS = ["BTC", "ETH", "USDT"];

export async function getPrices(symbols: string[], schemes: string[]): Promise<PriceBook> {
  const wanted = [...new Set([...ALWAYS, ...symbols])].filter(validKey).sort();
  const codes = [...new Set(schemes)].filter((c) => /^\d{5,6}$/.test(c));
  // Ask for every token in one call, so all prices share one time.
  await Promise.all([
    wanted.some((s) => !fresh(`crypto:${s}`)) ? refresh("crypto", () => loadCrypto(wanted)) : null,
    fresh("gold") ? null : refresh("gold", loadGold),
    fresh("usdInr") ? null : refresh("usdInr", loadFx),
    ...codes.filter((c) => !fresh(`nav:${c}`)).map((c) => refresh(`nav:${c}`, () => loadNav(c))),
  ]);
  const keys = [...wanted.map((s) => `crypto:${s}`), ...codes.map((c) => `nav:${c}`), "gold", "usdInr"];
  const saved = keys.every(fresh) ? null : await dailyFile();
  return {
    crypto: Object.fromEntries(wanted.map((s) => [s, quote(`crypto:${s}`, saved, FALLBACK_CRYPTO_INR[s], FALLBACK_AS_OF)])),
    nav: Object.fromEntries(codes.map((c) => [c, quote(`nav:${c}`, saved, FALLBACK_NAV[c], FALLBACK_NAV_DATE)])),
    gold: quote("gold", saved, FALLBACK_GOLD_GRAM, FALLBACK_AS_OF),
    usdInr: quote("usdInr", saved, FALLBACK_USD_INR, FALLBACK_AS_OF),
    fetchedAt: new Date().toISOString(),
  };
}
