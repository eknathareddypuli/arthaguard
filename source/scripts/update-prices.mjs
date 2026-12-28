/**
 * Runs once or twice a day on GitHub, without any key or secret of yours.
 * 1. Saves fund, gold, dollar and token prices to data/latest.json, the site's fallback.
 * 2. Opens a reminder issue when the scheme or bank rates in index.html are out of date.
 * A source that fails keeps its older prices, with their older dates.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const FILE = "data/latest.json";
const TOKENS = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", SUI: "sui", USDT: "tether", USDC: "usd-coin",
  BNB: "binancecoin", XRP: "ripple", ADA: "cardano", DOGE: "dogecoin", TRX: "tron", AVAX: "avalanche-2",
  DOT: "polkadot", LINK: "chainlink", LTC: "litecoin", NEAR: "near", UNI: "uniswap", AAVE: "aave",
  ATOM: "cosmos", SHIB: "shiba-inu", TON: "the-open-network", APT: "aptos", ARB: "arbitrum", OP: "optimism",
};
const good = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

async function get(url, as = "json") {
  let error;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { "user-agent": "ArthaGuard daily prices" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r[as]();
    } catch (e) { error = e; await new Promise((ok) => setTimeout(ok, (i + 1) * (globalThis.__fast ? 1 : 5_000))); }
  }
  throw new Error(`${url}: ${error.message}`);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** AMFI's list: "code;ISIN;ISIN;name;NAV;24-Dec-2026". Closed schemes, with old dates, are left out. */
export function parseAmfi(text, now) {
  const oldest = isoDay(now - 20 * 86_400_000);
  const rows = {};
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split(";");
    if (cells.length < 6 || !/^\d{5,6}$/.test(cells[0].trim())) continue;
    const nav = Number(cells.at(-2));
    const [d, m, y] = cells.at(-1).trim().split("-");
    const month = MONTHS.indexOf((m ?? "").toLowerCase()) + 1;
    const date = `${y}-${String(month).padStart(2, "0")}-${(d ?? "").padStart(2, "0")}`;
    if (month && good(nav) && date >= oldest) rows[cells[0].trim()] = { nav, date };
  }
  return rows;
}

/** Keeps yesterday's NAV beside today's, so the site can show the change. */
export function mergeNavs(old, rows) {
  const before = (code) => { const r = old.nav?.[code]; return r ? { nav: r[0], prev: r[1], date: old.navDates[r[2]] } : null; };
  const merged = Object.entries(rows).map(([code, r]) => {
    const b = before(code);
    return [code, r.nav, !b ? 0 : b.date < r.date ? b.nav : b.prev, r.date];
  });
  const navDates = [...new Set(merged.map((r) => r[3]))].sort().reverse();
  return { navDates, nav: Object.fromEntries(merged.map(([code, nav, prev, date]) => [code, [nav, prev, navDates.indexOf(date)]])) };
}

export async function buildFile(old, now) {
  const out = { ...old, updated: new Date(now).toISOString() };
  const failed = [];
  const part = async (name, job) => { try { Object.assign(out, await job()); } catch (e) { failed.push(`${name}: ${e.message}`); } };

  await part("mutual funds", async () => {
    const rows = parseAmfi(await get("https://portal.amfiindia.com/spages/NAVAll.txt", "text"), now);
    if (Object.keys(rows).length < 1000) throw new Error(`only ${Object.keys(rows).length} funds were found in the list`);
    return mergeNavs(old, rows);
  });
  await part("gold", async () => {
    const g = await get("https://xaus.com/api/v1/spot?currency=INR&unit=gram&compact=1");
    if (g.xau?.currency !== "INR" || g.xau?.unit !== "gram" || !good(g.xau.price)) throw new Error("unexpected format");
    const past = (await get("https://xaus.com/api/v1/history?days=7")).points.filter((p) => p.d < g.price_as_of.slice(0, 10));
    const last = past.at(-1);
    const base = last && Math.abs(g.spot_usd_oz / last.c - 1) < 1e-5 ? past.at(-2) : last;
    return { gold: { price: g.xau.price, asOf: g.price_as_of, ...(good(base?.c) ? { ch: (g.spot_usd_oz / base.c - 1) * 100 } : {}) } };
  });
  await part("dollar rate", async () => {
    const rows = (await get(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=INR&from=${isoDay(now - 7 * 86_400_000)}`)).sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!good(rows[0]?.rate)) throw new Error("no rate");
    return { usdInr: { price: rows[0].rate, prev: rows[1]?.rate, asOf: rows[0].date } };
  });
  await part("tokens", async () => {
    const d = await get(`https://api.coingecko.com/api/v3/simple/price?ids=${Object.values(TOKENS).join(",")}&vs_currencies=inr&include_24hr_change=true&include_last_updated_at=true`);
    const crypto = { ...old.crypto };
    for (const [symbol, id] of Object.entries(TOKENS)) {
      if (good(d[id]?.inr)) crypto[symbol] = { price: d[id].inr, ch: d[id].inr_24h_change, asOf: new Date(d[id].last_updated_at * 1000).toISOString() };
    }
    return { crypto };
  });
  return { out, failed };
}

/** What a person has to look up and type in, because no free source publishes it. */
export function ratesDue(rates, now) {
  const today = isoDay(now + 5.5 * 3_600_000);
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  const due = [];
  const left = days(today, rates.smallSavings.validUntil);
  if (left <= 3) due.push(`Small savings rates (${rates.smallSavings.period}) ${left < 0 ? "ended" : "end"} on ${rates.smallSavings.validUntil}. The Finance Ministry announces the next quarter around then.`);
  const age = days(rates.bankFd.asOf, today);
  if (age > 45) due.push(`Bank FD rates were collected on ${rates.bankFd.asOf}, ${age} days ago.`);
  return due;
}

const TITLE = "Rates need an update";
async function remind(due) {
  const { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token } = process.env;
  if (!due.length || !repo || !token) return;
  const api = (path, body) => fetch(`https://api.github.com/repos/${repo}${path}`, {
    method: body ? "POST" : "GET", body: body && JSON.stringify(body), headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
  }).then((r) => { if (!r.ok) throw new Error(`GitHub ${r.status}`); return r.json(); });
  const open = await api("/issues?state=open&per_page=100");
  if (open.some((i) => i.title === TITLE)) return;
  await api("/issues", { title: TITLE, body: `${due.map((d) => `- ${d}`).join("\n")}\n\nOpen \`index.html\` on GitHub, find the block marked RATES near the top, change the numbers and dates, and commit. Close this issue when done.` });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const now = Date.now();
  let old = {};
  try { old = JSON.parse(readFileSync(FILE, "utf8")); } catch { /* first run */ }
  const { out, failed } = await buildFile(old, now);
  mkdirSync("data", { recursive: true });
  if (failed.length < 4) writeFileSync(FILE, `${JSON.stringify(out)}\n`);
  console.log(`${Object.keys(out.nav ?? {}).length} funds, ${Object.keys(out.crypto ?? {}).length} tokens saved.`);
  for (const f of failed) console.log(`::warning::Kept older prices for ${f}`);
  try {
    const block = readFileSync("index.html", "utf8").match(/id="arthaguard-rates">([\s\S]*?)<\/script>/)?.[1];
    await remind(ratesDue(JSON.parse(block), now));
  } catch (e) { console.log(`::warning::The rates reminder did not run: ${e.message}`); }
  if (failed.length === 4) process.exitCode = 1;
}
