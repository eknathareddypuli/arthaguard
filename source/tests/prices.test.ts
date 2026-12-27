import { beforeEach, describe, expect, it, vi } from "vitest";

const ok = (body: unknown) => ({ ok: true, json: async () => body });
const respond = (url: string) =>
  url.includes("/simple/price") ? ok({ tether: { inr: 91 }, bitcoin: { inr: 5_500_000 } }) : ok({ data: [{ date: "24-12-2026", nav: "95.64310" }] });

describe("browser prices", () => {
  let saved: Record<string, string>;
  beforeEach(() => {
    vi.resetModules();
    vi.useRealTimers();
    saved = {};
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => saved[k] ?? null, setItem: (k: string, v: string) => { saved[k] = v; } } });
  });
  const load = async () => (await import("@/lib/prices")).getPrices;

  it("fetches live prices once, then uses the cache, also after a reload", async () => {
    const fetchMock = vi.fn(async (u: string) => respond(u));
    vi.stubGlobal("fetch", fetchMock);
    const book = await (await load())(["BTC"], ["122639"]);
    expect(book.crypto.BTC).toMatchObject({ price: 5_500_000, source: "live" });
    expect(book.nav["122639"]).toEqual({ price: 95.6431, source: "live", asOf: "2026-12-24" });
    vi.resetModules();
    await (await load())(["BTC"], ["122639"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("sends only names, never amounts, and nothing for an empty portfolio", async () => {
    const fetchMock = vi.fn(async (u: string) => respond(u));
    vi.stubGlobal("fetch", fetchMock);
    const get = await load();
    await get([], []);
    expect(fetchMock).not.toHaveBeenCalled();
    await get(["BTC"], ["../x"]);
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(["https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,tether&vs_currencies=inr"]);
  });
  it("falls back to sample, then keeps the last known price and pauses retries", async () => {
    const down = vi.fn(async () => { throw new Error("offline"); });
    vi.stubGlobal("fetch", down);
    const get = await load();
    expect((await get(["BTC"], [])).crypto.BTC.source).toBe("sample");
    await get(["BTC"], []);
    expect(down).toHaveBeenCalledTimes(1);
    expect((await get(["ADA"], [])).crypto.ADA.source).toBe("unavailable");

    saved["arthaguard:prices:v1"] = JSON.stringify([["crypto:BTC", { price: 5, asOf: "2026-12-01T00:00:00Z", expires: 1 }]]);
    vi.resetModules();
    expect((await (await load())(["BTC"], [])).crypto.BTC).toMatchObject({ price: 5, source: "stale" });
  });
});
