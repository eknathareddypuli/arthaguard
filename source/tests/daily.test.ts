import { afterEach, describe, expect, it, vi } from "vitest";
import seed from "../data/latest.json";
import { fromDaily, type DailyFile } from "@/lib/prices";
import rates from "@/lib/rates.json";
// @ts-expect-error plain script without types
import { buildFile, mergeNavs, parseAmfi, ratesDue } from "../scripts/update-prices.mjs";

const NOW = Date.parse("2026-12-28T18:10:00Z");
const amfi = (date: string, nav: number, n = 1200) => ["Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date", "", "Open Ended Schemes(Equity Scheme - Flexi Cap Fund)",
  ...Array.from({ length: n }, (_, i) => `${122639 + i};INF1;-;Fund; with a semicolon ${i};${nav + i};${date}`), "100001;INF2;-;Closed fund;10.5;06-Mar-2019", "100002;INF3;-;No value;N.A.;28-Dec-2026"].join("\r\n");
afterEach(() => vi.unstubAllGlobals());

describe("daily job", () => {
  it("reads AMFI's list and skips closed or empty schemes", () => {
    const r = parseAmfi(amfi("28-Dec-2026", 97), NOW);
    expect(Object.keys(r)).toHaveLength(1200);
    expect(r["122639"]).toEqual({ nav: 97, date: "2026-12-28" });
  });
  it("keeps the previous NAV for the daily change, and survives a second run the same day", () => {
    const first = mergeNavs(seed, { "122639": { nav: 97, date: "2026-12-28" } });
    expect(first).toEqual({ navDates: ["2026-12-28"], nav: { "122639": [97, 95.6431, 0] } });
    expect(mergeNavs(first, { "122639": { nav: 97, date: "2026-12-28" } })).toEqual(first);
  });
  it("saves a file the site can read, and keeps older prices for a source that fails", async () => {
    (globalThis as { __fast?: boolean }).__fast = true;
    vi.stubGlobal("fetch", vi.fn(async (u: string) => {
      if (u.includes("amfi")) return { ok: true, text: async () => amfi("28-Dec-2026", 97) };
      if (u.includes("frankfurter")) return { ok: true, json: async () => [{ date: "2026-12-28", rate: 93 }, { date: "2026-12-27", rate: 92.8 }] };
      return { ok: false, status: 503 };
    }));
    const { out, failed } = await buildFile(seed, NOW);
    expect(failed).toHaveLength(2);
    expect(out.gold).toEqual(seed.gold);
    const read = (k: string) => fromDaily(out as DailyFile, k);
    expect(read("nav:122639")).toMatchObject({ price: 97, asOf: "2026-12-28" });
    expect(read("usdInr")!.ch).toBeCloseTo((93 / 92.8 - 1) * 100, 8);
    expect(read("crypto:BTC")).toMatchObject({ price: 4_635_344 });
  });
  it("reminds about rates near their end date, and not before", () => {
    expect(ratesDue(rates, Date.parse("2026-12-10T00:00:00Z"))).toEqual([]);
    expect(ratesDue(rates, Date.parse("2026-12-29T00:00:00Z"))).toHaveLength(1);
    expect(ratesDue(rates, Date.parse("2027-03-01T00:00:00Z"))).toHaveLength(2);
  });
});
