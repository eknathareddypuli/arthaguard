/**
 * Prices, fetched straight from the visitor's browser. No API key and no server.
 * Order of preference: fresh cache, live request, last known price, sample price.
 */
import { FALLBACK_CRYPTO_INR, FALLBACK_NAV, FALLBACK_NAV_DATE } from "./samplePortfolio";
import { TOKENS } from "./tokens";
import type { PriceBook, PriceQuote } from "./types";

export const PRICE_URLS = { crypto: "https://api.coingecko.com/api/v3", nav: "https://api.mfapi.in" };

const CRYPTO_TTL = 110_000; // the keyless limit is about 5 calls a minute per IP address
const NAV_TTL = 3 * 60 * 60_000; // NAVs are published once a day
const RETRY_AFTER_FAILURE = 60_000;
const TIMEOUT = 8_000;
const KEY = "arthaguard:prices:v1";

interface Entry { price: number; asOf: string; expires: number }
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
        if (typeof k === "string" && e?.price > 0 && typeof e.asOf === "string" && typeof e.expires === "number") cache.set(k, e);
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

const put = (key: string, price: unknown, asOf: string, ttl: number) => {
  if (typeof price === "number" && Number.isFinite(price) && price > 0) store().set(key, { price, asOf, expires: Date.now() + ttl });
};
const fresh = (key: string) => (store().get(key)?.expires ?? 0) > Date.now();

/** A key is a built-in symbol (BTC) or a CoinGecko id (bitcoin). */
const coinIdOf = (key: string) => (Object.hasOwn(TOKENS, key) ? TOKENS[key] : key);
const validKey = (key: string) => Object.hasOwn(TOKENS, key) || /^[a-z0-9][a-z0-9._-]{0,99}$/.test(key);

async function loadCrypto(symbols: string[]) {
  const ids = symbols.map(coinIdOf).join(",");
  const data = (await getJson(`${PRICE_URLS.crypto}/simple/price?ids=${ids}&vs_currencies=inr`)) as Record<string, { inr?: number } | undefined>;
  const now = new Date().toISOString();
  for (const s of symbols) put(`crypto:${s}`, data[coinIdOf(s)]?.inr, now, CRYPTO_TTL);
}

async function loadNav(code: string) {
  const body = (await getJson(`${PRICE_URLS.nav}/mf/${code}/latest`)) as { data?: { date?: string; nav?: string }[] };
  const row = body.data?.[0];
  const [d, m, y] = (row?.date ?? "").split("-");
  if (!row?.nav || !y) throw new Error("no NAV in response");
  put(`nav:${code}`, Number(row.nav), `${y}-${m}-${d}`, NAV_TTL);
}

function quote(key: string, fallback: number | undefined, fallbackAsOf: string | null): PriceQuote {
  const hit = store().get(key);
  if (hit) return { price: hit.price, asOf: hit.asOf, source: hit.expires > Date.now() ? "live" : "stale" };
  if (fallback) return { price: fallback, asOf: fallbackAsOf, source: "sample" };
  return { price: null, asOf: null, source: "unavailable" };
}

export async function getPrices(symbols: string[], schemes: string[]): Promise<PriceBook> {
  // Nothing to price in crypto means no request to CoinGecko at all.
  const wanted = symbols.length ? [...new Set(["USDT", ...symbols])].filter(validKey).sort() : [];
  const codes = [...new Set(schemes)].filter((c) => /^\d{5,6}$/.test(c));
  // Ask for every token in one call, so all prices share one time.
  const dueCrypto = wanted.some((s) => !fresh(`crypto:${s}`));
  await Promise.all([
    dueCrypto ? refresh("crypto", () => loadCrypto(wanted)) : null,
    ...codes.filter((c) => !fresh(`nav:${c}`)).map((c) => refresh(`nav:${c}`, () => loadNav(c))),
  ]);
  return {
    crypto: Object.fromEntries(wanted.map((s) => [s, quote(`crypto:${s}`, FALLBACK_CRYPTO_INR[s], null)])),
    nav: Object.fromEntries(codes.map((c) => [c, quote(`nav:${c}`, FALLBACK_NAV[c], FALLBACK_NAV_DATE)])),
    fetchedAt: new Date().toISOString(),
  };
}
