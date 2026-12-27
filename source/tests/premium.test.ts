import { afterEach, describe, expect, it, vi } from "vitest";
import { formatInr, formatInrShort, formatPrice } from "@/lib/format";
import { GLOSSARY, splitTerms } from "@/lib/glossary";
import { DICT, KEYS, t } from "@/lib/i18n";
import { analyzePortfolio } from "@/lib/mathEngine";
import { getPrefs, setPrefs } from "@/lib/prefs";
import { createSamplePortfolio, fallbackPrices, isSample } from "@/lib/samplePortfolio";
import { fallPct, fromNow, SCENARIOS, stress, timeline } from "@/lib/stories";

const TODAY = "2026-12-27";
const p = createSamplePortfolio(TODAY);
const a = analyzePortfolio(p, fallbackPrices(), TODAY);
vi.stubGlobal("window", { localStorage: { setItem() {} }, matchMedia: () => ({ matches: false }) });
vi.stubGlobal("document", { documentElement: { dataset: {}, toggleAttribute() {} } });
afterEach(() => setPrefs({ lang: "en", private: false, theme: "auto" }));

describe("stress test", () => {
  it("halves crypto only, and adds up", () => {
    const r = stress(p.holdings, a.holdings, SCENARIOS[0].shock);
    const crypto = a.buckets.find((b) => b.bucket === "crypto")!.value;
    expect(r.before).toBeCloseTo(a.metrics.totalValueInr, 4);
    expect(r.before - r.after).toBeCloseTo(crypto / 2, 4);
    expect(r.buckets.reduce((s, b) => s + b.after, 0)).toBeCloseTo(r.after, 4);
  });
  it("leaves deposits, EPF and debt funds alone", () => {
    const all = SCENARIOS[3].shock;
    for (const id of ["s-fd1", "s-ppf", "s-epf", "s-mf4", "s-ins"]) expect(fallPct(p.holdings.find((h) => h.id === id)!, all)).toBe(0);
    expect(fallPct(p.holdings.find((h) => h.id === "s-sgb")!, all)).toBe(20);
  });
});

describe("timeline", () => {
  const tl = timeline(p.holdings, a.holdings, TODAY);
  it("sorts events, and accounts for every rupee once", () => {
    const dates = tl.events.map((e) => e.date);
    expect(dates).toEqual([...dates].sort());
    const locked = tl.events.filter((e) => e.kind === "free").reduce((s, e) => s + e.value, 0) + tl.undated.reduce((s, v) => s + v.value, 0);
    expect(tl.reachable + locked).toBeCloseTo(a.metrics.totalValueInr, 4);
    expect(tl.undated.map((v) => v.id)).toEqual(["s-epf"]);
  });
  it("words distances plainly", () => {
    expect([TODAY, "2027-01-05", "2027-01-27", "2028-12-27", "2030-03-27"].map((d) => fromNow(d, TODAY))).toEqual(["Today", "In 9 days", "In 1 month", "In 2 years", "In 3 years, 3 months"]);
  });
});

describe("languages", () => {
  it.each(Object.entries(DICT))("%s covers every label", (_, words) => {
    expect(words).toHaveLength(KEYS.length);
    expect(words.every((w) => w.trim())).toBe(true);
    const line = words[KEYS.length - 1];
    expect(line).toContain("SEBI");
    expect(line).toContain("30%");
  });
  it("switches", () => { setPrefs({ lang: "te" }); expect(t("Compare")).toBe("పోల్చండి"); });
});

describe("private mode", () => {
  it("hides own amounts but not public prices", () => {
    setPrefs({ private: true });
    expect(getPrefs().private).toBe(true);
    expect(formatInr(123456) + formatInrShort(9e6)).not.toMatch(/\d/);
    expect(formatPrice(5_900_000)).toContain("59,00,000");
  });
});

describe("plain words", () => {
  it("marks a term once, and only as a whole word", () => {
    expect(splitTerms("CAGR beats CAGR, not CAGRs").filter((x) => x.term).map((x) => x.text)).toEqual(["CAGR"]);
    expect(splitTerms("taxed at slab, 1% TDS").filter((x) => x.term).map((x) => x.text)).toEqual(["slab", "TDS"]);
    expect(splitTerms("plain text").map((x) => x.text).join("")).toBe("plain text");
    expect(Object.values(GLOSSARY).every((v) => v.length < 110)).toBe(true);
  });
});

it("knows sample data from the visitor's own", () => {
  expect(isSample(p)).toBe(true);
  expect(isSample({ ...p, holdings: [] })).toBe(false);
});
