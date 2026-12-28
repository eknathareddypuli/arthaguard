import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fundLots } from "@/lib/mathEngine";
import { matchFund, mergeFunds, parseStatement, pdfLines, StatementError, toHolding } from "@/lib/statement";
import type { MutualFundHolding } from "@/lib/types";
import { portfolioSchema } from "@/lib/validation";

afterEach(() => vi.unstubAllGlobals());
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const lib = async () => (await import("pdfjs-dist/legacy/build/pdf.mjs")) as any;
const file = (f: string) => { const b = readFileSync(`tests/fixtures/${f}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const code = (p: Promise<unknown>) => p.then(() => "none", (e: StatementError) => e.code);

describe("fund statement", () => {
  it("opens locked files of both kinds, and only with the right password", async () => {
    const pdf = await lib();
    for (const f of ["fund-statement.pdf", "fund-statement-aes256.pdf"]) {
      expect(await code(pdfLines(file(f), "", pdf))).toBe("password");
      expect(await code(pdfLines(file(f), "nope", pdf))).toBe("wrong-password");
      expect((await pdfLines(file(f), "Test@123", pdf)).length).toBeGreaterThan(50);
    }
    expect(await code(pdfLines(new TextEncoder().encode("%PDF-1.4 broken").buffer as ArrayBuffer, "", pdf))).toBe("other");
  });
  it("reads every purchase still held, and takes out what was sold, oldest first", async () => {
    const s = parseStatement(await pdfLines(file("fund-statement.pdf"), "Test@123", await lib()));
    expect([s.from, s.to, s.closed]).toEqual(["2020-01-01", "2026-12-24", 1]);
    expect(s.funds.map((f) => [f.name, f.isin])).toEqual([["Alpha Flexi Cap Fund - Direct Plan - Growth", "INF123A01AB1"], ["Beta Small Cap Fund - Regular Plan - Growth", "INF999B01CD2"]]);
    const [a, b] = s.funds;
    // SIP of 20 instalments: units are 5000 / (50 x 1.01^i); 300 units sold takes the first three and part of the fourth.
    const bought = Array.from({ length: 20 }, (_, i) => Number((5000 / Number((50 * 1.01 ** i).toFixed(4))).toFixed(3)));
    const sold = bought[0] + bought[1] + bought[2];
    expect(a.lots).toHaveLength(18);
    expect(a.lots[0]).toEqual({ date: "2023-06-01", units: 250, cost: 10_000 });
    expect(a.lots[1].date).toBe("2024-06-05");
    expect(a.lots[1].units).toBeCloseTo(bought[3] - (300 - sold), 3);
    expect(a.lots[1].cost).toBeCloseTo((5000 * (bought[3] - (300 - sold))) / bought[3], 1);
    expect(a.lots.reduce((n, l) => n + l.units, 0)).toBeCloseTo(a.units, 2);
    // Opening units have no date of their own; their cost is what the stated total leaves.
    expect(b.lots).toEqual([{ date: "2020-01-01", units: 100, cost: 8_000 }, { date: "2021-03-12", units: 190, cost: 25_000 }]);
    expect(b.notes).toHaveLength(1);
    expect(b).toMatchObject({ units: 290, nav: 210.5, navOn: "2026-12-24" });
  });
  it("leaves out a fund whose rows do not add up, and says which", async () => {
    const s = parseStatement(await pdfLines(file("fund-statement.pdf"), "Test@123", await lib()));
    expect(s.failed).toEqual(["Delta Mid Cap Fund - Direct Plan - Growth"]);
  });
  it("keeps nothing personal", async () => {
    const s = parseStatement(await pdfLines(file("fund-statement.pdf"), "Test@123", await lib()));
    expect(JSON.stringify(s)).not.toMatch(/RAVI|SITA|ABCDE|1234567|someone|Chennai|9800/i);
  });
  it("explains the statements it cannot use", () => {
    const why = (l: string[]) => { try { parseStatement(l); return "none"; } catch (e) { return (e as StatementError).code; } };
    expect(why(["Consolidated Account Summary", "Folio No Scheme Cost Value"])).toBe("summary");
    expect(why(["National Securities Depository Limited"])).toBe("demat");
    expect(why(["hello"])).toBe("other");
    expect(why([])).toBe("other");
  });
  it("accepts a fund only when the ISIN is the same", async () => {
    const isins: Record<string, string> = { "1": "INF000000001", "2": "INF123A01AB1" };
    vi.stubGlobal("fetch", vi.fn(async (u: string) => ({ json: async () => ({ meta: { isin_growth: isins[/mf\/(\d+)/.exec(u)![1]], scheme_category: "Equity Scheme - Flexi Cap Fund" } }) })));
    const hits = [{ schemeCode: 1, schemeName: "Alpha Flexi Cap Fund - Direct Plan - Growth" }, { schemeCode: 2, schemeName: "Alpha Flexi Cap - Direct - Growth" }];
    const f = { name: "Alpha Flexi Cap Fund - Direct Plan - Growth", isin: "INF123A01AB1" };
    expect(await matchFund(f, "2026-12-24", async () => hits)).toMatchObject({ code: "2" });
    expect(await matchFund({ ...f, isin: "INF000000009" }, "2026-12-24", async () => hits)).toBeNull();
    expect(await matchFund({ ...f, isin: null }, "2026-12-24", async () => hits)).toBeNull();
  });
  it("becomes a valid holding, and replaces the fund already listed", async () => {
    const s = parseStatement(await pdfLines(file("fund-statement.pdf"), "Test@123", await lib()));
    const made = s.funds.map((f, i) => toHolding(f, i ? null : { code: "122639", category: "Equity Scheme - Flexi Cap Fund", name: f.name }, "Self", s.to!, `n${i}`));
    expect(portfolioSchema.safeParse({ version: 1, settings: { taxSlabPct: 30, inflationPct: 6, includeCess: false }, holdings: made }).success).toBe(true);
    expect(fundLots(made[0], 1000, "2026-12-28").reduce((n, l) => n + l.value, 0)).toBeCloseTo(1000, 6);
    const old: MutualFundHolding = { ...made[0], id: "mine", category: "Mid Cap", lots: undefined, units: 5 };
    const m = mergeFunds([old, { ...old, id: "second-sip" }, { ...old, id: "hers", owner: "Spouse" }], made);
    expect([m.added, m.updated, m.holdings.map((h) => h.id)]).toEqual([1, 1, ["mine", "hers", "n1"]]);
    expect(m.holdings[0]).toMatchObject({ category: "Mid Cap", units: made[0].units });
  });
});
