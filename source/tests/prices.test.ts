import { beforeEach, describe, expect, it, vi } from "vitest";
import { quoteTag } from "@/lib/freshness";

const ok = (body: unknown) => ({ ok: true, json: async () => body });
const DAILY = { updated: "2026-12-26T18:10:00Z", crypto: { ADA: { price: 11, ch: 1, asOf: "2026-12-26T18:00:00Z" } }, navDates: ["2026-12-24"], nav: { "111111": [50, 40, 0] } };
const respond = (url: string) => {
  if (url.includes("/simple/price")) return ok({ tether: { inr: 91, inr_24h_change: 0 }, bitcoin: { inr: 5_500_000, inr_24h_change: 10, last_updated_at: 1798391331 }, ethereum: { inr: 170_000 } });
  if (url.includes("mfapi")) return ok({ data: [{ date: "23-12-2026", nav: "96.32450" }, { date: "24-12-2026", nav: "95.64310" }] });
  if (url.includes("/spot")) return ok({ xau: { price: 10_000, currency: "INR", unit: "gram" }, spot_usd_oz: 3636.98999, price_as_of: "2026-12-27T17:08:47Z" });
  if (url.includes("/history")) return ok({ points: [{ d: "2026-12-23", c: 3624.84 }, { d: "2026-12-24", c: 3636.99 }] });
  if (url.includes("frankfurter")) return ok([{ date: "2026-12-26", quote: "INR", rate: 92.79 }, { date: "2026-12-27", quote: "INR", rate: 92.8 }]);
  return ok(DAILY);
};

describe("browser prices", () => {
  let saved: Record<string, string>;
  beforeEach(() => {
    vi.resetModules();
    vi.useRealTimers();
    saved = {};
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => saved[k] ?? null, setItem: (k: string, v: string) => { saved[k] = v; } } });
  });
  const load = async () => (await import("@/lib/prices")).getPrices;
  const mock = (f: (u: string) => unknown = respond) => { const m = vi.fn(async (u: string) => f(u)); vi.stubGlobal("fetch", m); return m; };

  it("reads every source with its daily change, then uses the cache, also after a reload", async () => {
    const m = mock();
    const book = await (await load())(["BTC"], ["122639"]);
    expect(book.crypto.BTC).toMatchObject({ price: 5_500_000, source: "live", changePct: 10 });
    expect(book.nav["122639"]).toMatchObject({ price: 95.6431, source: "live", asOf: "2026-12-24" });
    expect(book.nav["122639"].changePct).toBeCloseTo((95.6431 / 96.3245 - 1) * 100, 8);
    // On a Sunday the price repeats Thursday's close, so the move is measured from Wednesday's.
    expect(book.gold!.changePct).toBeCloseTo((3636.99 / 3624.84 - 1) * 100, 3);
    expect(book.usdInr).toMatchObject({ price: 92.8, asOf: "2026-12-27" });
    const calls = m.mock.calls.length;
    vi.resetModules();
    await (await load())(["BTC"], ["122639"]);
    expect(m).toHaveBeenCalledTimes(calls);
  });
  it("uses the dated NAV address, because the plain one is blocked in browsers", async () => {
    const m = mock();
    await (await load())([], ["122639", "../x"]);
    const nav = m.mock.calls.map((c) => c[0]).filter((u) => u.includes("mfapi"));
    expect(nav).toHaveLength(1);
    expect(nav[0]).toMatch(/\/mf\/122639\?startDate=\d{4}-\d\d-\d\d&endDate=\d{4}-\d\d-\d\d$/);
  });
  it("sends only names, never amounts", async () => {
    const m = mock();
    await (await load())(["SOL"], []);
    const crypto = m.mock.calls.map((c) => c[0]).filter((u) => u.includes("coingecko"));
    expect(crypto).toEqual(["https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,tether&vs_currencies=inr&include_24hr_change=true&include_last_updated_at=true"]);
  });
  it("uses the daily file when the live sources are blocked", async () => {
    mock((u) => { if (u.startsWith("http")) throw new TypeError("Failed to fetch"); return ok(DAILY); });
    const b = await (await load())(["ADA"], ["111111"]);
    expect(b.crypto.ADA).toMatchObject({ price: 11, source: "daily", changePct: 1 });
    expect(b.nav["111111"]).toMatchObject({ price: 50, source: "daily", asOf: "2026-12-24", changePct: 25 });
    expect(b.crypto.BTC.source).toBe("sample");
  });
  it("keeps the newer of the last known price and the daily file, and pauses retries", async () => {
    const m = mock((u) => { if (u.startsWith("http")) throw new Error("offline"); return ok(DAILY); });
    const entry = (asOf: string) => JSON.stringify([["crypto:ADA", { price: 5, asOf, expires: 1, ch: null }]]);
    saved["arthaguard:prices:v2"] = entry("2026-12-27T00:00:00Z");
    const get = await load();
    expect((await get(["ADA"], [])).crypto.ADA).toMatchObject({ price: 5, source: "stale" });
    const calls = m.mock.calls.length;
    await get(["ADA"], []);
    expect(m).toHaveBeenCalledTimes(calls);
    saved["arthaguard:prices:v2"] = entry("2026-12-20T00:00:00Z");
    vi.resetModules();
    expect((await (await load())(["ADA"], [])).crypto.ADA).toMatchObject({ price: 11, source: "daily" });
  });
});

describe("price age", () => {
  const nav = (asOf: string) => ({ price: 1, source: "live" as const, asOf });
  const at = (s: string) => new Date(`${s}T06:00:00Z`);
  it("treats the last working day's NAV as the latest, also over a long weekend", () => {
    expect(quoteTag(nav("2026-12-24"), "nav", at("2026-12-27"))).toEqual({ text: "Latest NAV, 24 Dec", old: false });
    expect(quoteTag(nav("2026-12-24"), "nav", at("2026-12-29")).old).toBe(false);
    expect(quoteTag(nav("2026-12-24"), "nav", at("2026-12-30"))).toEqual({ text: "Old NAV, 24 Dec", old: true });
  });
  it("calls a token price old after an hour", () => {
    const q = { price: 1, source: "stale" as const, asOf: "2026-12-27T05:30:00Z" };
    expect(quoteTag(q, "crypto", at("2026-12-27"))).toMatchObject({ old: false });
    expect(quoteTag(q, "crypto", new Date("2026-12-27T07:00:00Z"))).toMatchObject({ old: true });
  });
});
