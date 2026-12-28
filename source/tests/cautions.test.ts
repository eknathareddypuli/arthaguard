import { describe, expect, it } from "vitest";
import { ASSET_TYPES } from "@/lib/catalog";
import { bankCautions, coinCautions, draftCautions, fundCautions, holdingCautions, reminders, swapCautions } from "@/lib/cautions";
import { exitFacts } from "@/lib/compare";
import { analyzePortfolio, goldValue } from "@/lib/mathEngine";
import { melt, MELT_KINDS } from "@/lib/melt";
import { RATES } from "@/lib/rates";
import { createSamplePortfolio, DEFAULT_SETTINGS, fallbackPrices } from "@/lib/samplePortfolio";
import type { BankHolding, CryptoHolding, Holding } from "@/lib/types";
import { ADVICE, PREDICTION } from "./helpers/wordingRules";

const today = "2026-12-27";
const now = new Date("2026-12-27T17:30:00Z");
const prices = fallbackPrices();
const settings = DEFAULT_SETTINGS;
const p = createSamplePortfolio(today);
const analysis = analyzePortfolio(p, prices, today);
const ctx = { holdings: p.holdings, analysis, settings, prices, today, now };
const of = (id: string) => holdingCautions(p.holdings.find((h) => h.id === id)!, analysis.holdings.find((v) => v.id === id)!, ctx).map((c) => c.id);
const fd = (x: Partial<BankHolding> = {}): BankHolding => ({ id: "n", bucket: "bank", bankName: "Bank A", schemeType: "FD", principal: 100_000, ratePct: 6.5, startDate: today, maturityDate: "2029-12-27", taxSlabPct: null, currentValue: null, originalSubscriber: false, ...x });
const coin = (x: Partial<CryptoHolding> = {}): CryptoHolding => ({ id: "n", bucket: "crypto", symbol: "BTC", coinId: null, quantity: 0.01, buyPrice: 9_000_000, buyCurrency: "INR", venue: "Indian exchange", purchaseDate: "2025-01-01", ...x });
const draft = (h: Holding, holdings: Holding[] = []) => draftCautions(h, { holdings, settings, prices, today, now }).map((c) => c.id);

describe("cautions on a holding", () => {
  it("finds what applies and stays quiet otherwise", () => {
    expect(of("s-fd1")).toEqual(expect.arrayContaining(["uninsured", "inflation", "exit"]));
    expect(of("s-ppf")).toEqual([]);
    expect(of("s-c2")).toContain("loss");
    expect(of("s-c4")).toContain("offshore");
    expect(of("s-mf1")).toContain("overlap");
    expect(of("s-ins")).toContain("inflation");
  });
  it("warns before the lower tax rate starts", () => {
    const f = { ...p.holdings.find((h) => h.id === "s-mf3")!, purchaseDate: "2026-01-20" } as Holding;
    const a = analyzePortfolio({ ...p, holdings: [f] }, prices, today);
    expect(holdingCautions(f, a.holdings[0], { ...ctx, holdings: [f], analysis: a }).map((c) => c.id)).toContain("taxDate");
    expect(reminders([f], a, today)[0]).toMatchObject({ date: "2027-01-20" });
  });
});

describe("before you add", () => {
  it("counts deposits at the same bank together", () => {
    const own = fd({ id: "o", principal: 400_000 });
    expect(draft(fd(), [own])).not.toContain("uninsured");
    expect(draft(fd({ principal: 150_000 }), [own])).toContain("uninsured");
    expect(draft(fd({ principal: 150_000, bankName: "Bank B" }), [own])).not.toContain("uninsured");
  });
  it("compares a rate with what is usual", () => {
    expect(draft(fd({ ratePct: 9.5 }))).toContain("highRate");
    expect(draft(fd({ ratePct: 7 }))).not.toContain("highRate");
  });
  it("shows the new crypto share, but not for a first holding", () => {
    expect(draft(coin(), [fd({ id: "o" })])).toContain("cryptoShare");
    expect(draft(coin(), [])).not.toContain("cryptoShare");
  });
});

describe("things not owned yet", () => {
  it("marks banks, tokens and funds", () => {
    const by = (n: string) => bankCautions(RATES.bankFd.banks.find((b) => b.name.startsWith(n))!, "y3").map((c) => c.id);
    expect(by("State Bank")).toEqual([]);
    expect(by("Jana")).toEqual(["highRate", "small"]);
    const c = { id: "x", symbol: "X", name: "X", rank: 200, price: 1, marketCap: 1e9, change1d: -14, change1y: 0, fromPeakPct: -92 };
    expect(coinCautions(c).map((x) => x.id)).toEqual(["sharp", "peak", "small"]);
    expect(coinCautions({ ...c, marketCap: 1e14, change1d: 1, fromPeakPct: -20 })).toEqual([]);
    const s = { latest: { date: today, nav: 1 }, y1: 1, y3: null, y5: null, worstFallPct: -38, since: "2025-01-01" };
    expect(fundCautions(s, "Flexi Cap", p.holdings).map((x) => x.id)).toEqual(["fall", "new", "overlap"]);
  });
  const swap = (id: string, alt: string, years = 5) => {
    const h = p.holdings.find((x) => x.id === id)!;
    const v = analysis.holdings.find((x) => x.id === id)!;
    return swapCautions(h, v, ASSET_TYPES.find((a) => a.id === alt)!, years, exitFacts(h, v, p.holdings, settings, today), today);
  };
  it("stops a swap that breaks a lock-in, ends cover, loses a tax benefit or adds a lock", () => {
    expect(swap("s-ppf", "nsc").map((c) => c.id)).toEqual(expect.arrayContaining(["locked", "benefit"]));
    expect(swap("s-ins", "crypto").map((c) => c.id)).toEqual(expect.arrayContaining(["cover", "surrender", "risk", "crypto"]));
    expect(swap("s-sgb", "gold").map((c) => c.id)).toContain("benefit");
    expect(swap("s-sav", "ppf").map((c) => c.id)).toContain("newLock");
  });
  it("never advises or predicts, in any caution", () => {
    const texts = [
      ...p.holdings.flatMap((h) => [...holdingCautions(h, analysis.holdings.find((v) => v.id === h.id)!, ctx), ...draftCautions(h, ctx), ...ASSET_TYPES.flatMap((a) => swap(h.id, a.id))]),
      ...RATES.bankFd.banks.flatMap((b) => bankCautions(b, "y1")),
    ].map((c) => c.text).concat(MELT_KINDS.flatMap((k) => [k.caution, k.taxNote]));
    expect(texts.length).toBeGreaterThan(100);
    expect(texts.filter((x) => [...ADVICE, ...PREDICTION].some((r) => r.test(x)) || /NaN|undefined|null|Infinity/.test(x))).toEqual([]);
  });
});

describe("live gold and daily change", () => {
  it("values gold by weight and purity", () => {
    const g = { ...prices, gold: { price: 10_000, source: "live" as const, asOf: "2026-12-27T17:00:00Z", changePct: 25 } };
    expect(goldValue({ kind: "Gold", grams: 12, purity: 22 }, g)).toBeCloseTo(110_000, 6);
    expect(goldValue({ kind: "Gold" }, g)).toBeNull();
    const h = { ...p.holdings.find((x) => x.id === "s-gold")!, grams: 10, purity: 24 } as Holding;
    const a = analyzePortfolio({ ...p, holdings: [h, fd()] }, g, today);
    expect(a.holdings[0].value).toBe(100_000);
    expect(a.day).toEqual({ changeInr: 20_000, count: 1 });
  });
});

describe("home page example", () => {
  const run = (id: string, amount = 100_000, rate?: number) => { const k = MELT_KINDS.find((x) => x.id === id)!; return melt(k, amount, rate ?? k.rate); };
  it("turns 7% into 4.9%, then -1.0%, and every rupee is accounted for", () => {
    const m = run("fd");
    expect(m.afterTax).toBeCloseTo(4.9, 10);
    expect(m.real).toBeCloseTo(-1.0377, 3);
    expect(m.earned - m.tax - m.prices).toBeCloseTo(m.left, 8);
  });
  it("uses each kind's own tax", () => {
    expect(run("fund").tax).toBe(0);
    expect(run("fund", 5_000_000).tax).toBeCloseTo((600_000 - 125_000) * 0.125, 6);
    expect(run("crypto").tax).toBeCloseTo(6_000, 6);
    expect(run("policy").tax).toBe(0);
  });
});
