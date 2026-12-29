import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { budgetSchema, touchesOf, type Touch } from "@/lib/budget";
import { addDays } from "@/lib/dates";
import { afford, cardFixed, cardMinimum, cardYearlyPct, emiOf, emiOrCash, goldBill, rentOrBuy } from "@/lib/everyday";
import { ideaFor, IDEAS } from "@/lib/ideas";
import { LIFE_EVENTS } from "@/lib/lifeEvents";
import { analyzePortfolio } from "@/lib/mathEngine";
import { redFlags } from "@/lib/redFlags";
import { checkUp, fixProgress, gainTax, milestones, monthNote, openGains, season, shownMilestones, sinceLastVisit, usualSpend, withSpend, yearNote, yearsRecorded } from "@/lib/rhythm";
import { createSamplePortfolio, DEFAULT_SETTINGS, fallbackPrices } from "@/lib/samplePortfolio";
import type { Portfolio, Snapshot } from "@/lib/types";
import { portfolioSchema } from "@/lib/validation";
import { ADVICE, PREDICTION } from "./helpers/wordingRules";

const TODAY = "2026-12-28";
const prices = fallbackPrices();
const sample = createSamplePortfolio(TODAY);
const analysis = analyzePortfolio(sample, prices, TODAY);
const snap = (month: string, value: number, invested: number, owed = 0, flags?: string[]): Snapshot => ({ month, on: `${month}-20`, value, invested, owed, buckets: [{ bucket: "bank", value, invested }], ...(flags ? { flags } : {}) });

describe("this month", () => {
  it("shows what changed since the last record, and which cautions are new or gone", () => {
    const p = { ...sample, history: [snap("2026-10", 90, 80), snap("2026-11", 100, 90, 20, ["a", "b"]), snap("2026-12", 130, 105, 15, ["b", "c"])] };
    const n = monthNote(p, analysis, TODAY);
    expect(n.then?.month).toBe("2026-11");
    expect(n.change).toMatchObject({ value: 30, added: 15, growth: 15, owed: -5 });
    expect([n.newFlags, n.goneFlags]).toEqual([["c"], ["a"]]);
    // A record made before cautions were kept cannot say what is new.
    expect(monthNote({ ...p, history: [snap("2026-11", 1, 1), snap("2026-12", 1, 1, 0, ["x"])] }, analysis, TODAY).newFlags).toEqual([]);
    expect(monthNote({ ...sample, history: [] }, analysis, TODAY).change).toBeNull();
  });
  it("greets only after a real gap", () => {
    const p = { ...sample, lastVisit: { on: "2026-12-07", value: 100, flags: ["a"] } };
    expect(sinceLastVisit(p, 140, ["a", "b"], TODAY)).toMatchObject({ days: 21, ago: "3 weeks ago", change: 40, newFlags: 1 });
    expect(sinceLastVisit({ ...p, lastVisit: { on: TODAY, value: 1, flags: [] } }, 5, [], TODAY)).toBeNull();
    expect(sinceLastVisit(sample, 5, [], TODAY)).toBeNull();
  });
  it("ticks each check by itself", () => {
    const by = (p: Portfolio) => Object.fromEntries(checkUp(p, analyzePortfolio(p, prices, TODAY), prices, TODAY).map((s) => [s.id, s.done]));
    expect(by(sample)).toEqual({ shares: true, sips: true, values: true, loans: true, spend: false, backup: false });
    const stale: Portfolio = { ...sample, exportedOn: "2026-12-20", spends: [{ month: "2026-11", amount: 5 }], loans: sample.loans!.map((l) => ({ ...l, asOf: "2026-01-01" })), holdings: sample.holdings.map((h) => (h.id === "s-sh1" && h.bucket === "other" ? { ...h, priceOn: "2026-12-01" } : h.bucket === "mutualFund" && h.sip ? { ...h, sip: { ...h.sip, countedTo: "2026-10-01" } } : h)) };
    expect(by(stale)).toEqual({ shares: false, sips: false, values: true, loans: false, spend: true, backup: true });
  });
  it("takes the middle of the last three months of spending", () => {
    let s = withSpend(undefined, "2026-09", 50); s = withSpend(s, "2026-11", 400); s = withSpend(s, "2026-10", 60);
    expect(s.map((x) => x.month)).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(usualSpend(s)).toBe(60);
    expect(withSpend(s, "2026-11", 70)).toHaveLength(3);
    expect(usualSpend([{ month: "2026-01", amount: 10 }, { month: "2026-02", amount: 30 }])).toBe(20);
    expect(usualSpend([])).toBeUndefined();
  });
  it("puts the right page first in each season", () => {
    expect(["2027-02-01", "2027-03-10", "2027-04-03", "2027-05-01", "2027-06-20", "2027-08-15", "2026-11-05", TODAY].map((d) => season(d)?.id ?? null)).toEqual(["budget", "march", "year", "gold", "return", null, "gold", null]);
  });
});

describe("progress", () => {
  it("marks safety, never a rise in prices", () => {
    const p: Portfolio = { ...sample, loans: [{ ...sample.loans![0], first: 3_600_000 }], exportedOn: TODAY };
    const all = milestones(p, analysis, TODAY);
    const { reached, next } = shownMilestones(all);
    expect(reached.map((m) => m.id)).toEqual(expect.arrayContaining(["ready-3", "loan-s-l1-50", "backup"]));
    expect(reached.map((m) => m.id)).not.toContain("ready-1");
    expect(next.map((m) => m.id)).toContain("ready-6");
    expect(all.map((m) => m.title).join()).not.toMatch(/gain|profit|return|went up/i);
    // Crypto at twice the price reaches nothing new.
    const dear = { ...prices, crypto: Object.fromEntries(Object.entries(prices.crypto).map(([k, q]) => [k, { ...q, price: k === "USDT" ? q.price! : q.price! * 2 }])) };
    const richer = shownMilestones(milestones(p, analyzePortfolio(p, dear, TODAY), TODAY));
    expect(richer.reached.map((m) => m.id)).toEqual(reached.map((m) => m.id));
  });
  it("counts what the visitor decided", () => {
    const fixes = { a: { state: "look" as const, on: TODAY }, b: { state: "accept" as const, on: TODAY }, c: { state: "done" as const, on: TODAY }, gone: { state: "done" as const, on: TODAY } };
    expect(fixProgress(["a", "b", "c", "d"], fixes)).toEqual({ left: 3, looking: 1, still: 1, accepted: 1, gone: 1 });
    expect(fixProgress([], undefined).left).toBe(0);
  });
  it("sums up a tax year", () => {
    const p: Portfolio = { ...sample, spends: [{ month: "2026-05", amount: 10 }, { month: "2026-03", amount: 99 }], advanceTax: { year: 2026, short: 0, long: 0, crypto: 0, other: 0, tds: 5, paid: 7, senior: false }, history: [snap("2026-02", 1, 1), snap("2026-03", 100, 100, 50), snap("2026-08", 150, 120, 45), snap("2026-12", 180, 130, 40)] };
    expect(yearNote(p, 2026, TODAY)).toMatchObject({ name: "2026-27", from: { month: "2026-03" }, to: { month: "2026-12" }, change: { added: 30, growth: 50, owed: -10 }, taxPaid: 12, spent: 10, whole: false, biggest: { bucket: "bank", value: 80 } });
    expect(yearNote(p, 2026, "2027-04-01")?.whole).toBe(true);
    expect(yearsRecorded(p, TODAY)).toEqual([2026, 2025]);
    expect(yearNote({ ...p, history: [snap("2026-12", 1, 1)] }, 2026, TODAY)).toBeNull();
  });
});

describe("idea of the day", () => {
  const owns = touchesOf(sample);
  it("stays the same all day, and shows every fitting idea before repeating one", () => {
    expect(ideaFor(TODAY, owns)).toEqual(ideaFor(TODAY, owns));
    const seen = Array.from({ length: 200 }, (_, i) => ideaFor(addDays(TODAY, i), owns));
    const fit = IDEAS.filter((x) => owns.has(x.for));
    expect(new Set(seen.map((x) => x.id)).size).toBe(fit.length);
    for (let i = 1; i < seen.length; i++) expect(seen[i].id).not.toBe(seen[i - 1].id);
    expect(new Set(Array.from({ length: 30 }, (_, i) => ideaFor(addDays(TODAY, i), owns).id)).size).toBeGreaterThan(28);
  });
  it("works for someone who owns nothing yet", () => {
    expect(ideaFor(TODAY, new Set<Touch>(["everyone"]))).toBeDefined();
  });
  it("has unique ids and links that exist", () => {
    expect(new Set(IDEAS.map((x) => x.id)).size).toBe(IDEAS.length);
    const hrefs = [...IDEAS.map((x) => x.href), ...LIFE_EVENTS.flatMap((e) => e.tasks.map((t) => t.href))].filter((x): x is string => Boolean(x));
    const pages = readFileSync("components/pages/pages.tsx", "utf8");
    // Links in the Tools list are held to the same rule.
    hrefs.push(...[...readFileSync("components/dashboard/Tools.tsx", "utf8").matchAll(/\["(#[\w/]+|[\w-]+\/)", "/g)].map((m) => m[1]));
    for (const h of hrefs) expect(h.startsWith("#") ? /^#(flags|month|sold|afford|compare|fit|return|budget|year|calc\/(gap|idle|sip|policy|halves|gold|coin|deductions|waiting|levers)|plan\/loans\/(sooner|prepay|finish|part|first|move|ask)|plan\/(ready|loans|goals|retire|mix|deposits|tax|events|family)|explore\/fundcheck)$/.test(h) : pages.includes(`slug: "${h.replace("/", "")}"`), h).toBe(true);
    for (const e of LIFE_EVENTS) expect(new Set(e.tasks.map((t) => t.id)).size).toBe(e.tasks.length);
  });
});

describe("everyday tools", () => {
  it("adds up a gold bill", () => {
    // 1,00,000 gold + 12,000 making = 1,12,000. GST 3% = 3,360. One hallmark at 75 + 18% = 88.50.
    const r = goldBill({ grams: 10, carat: 22, ratePerGram: 10_000, making: 12, makingIs: "percent", stones: 0, pieces: 1, billed: 118_000 });
    expect(r.total).toBeCloseTo(115_448.5, 6);
    expect(r.over).toBeCloseTo(2_551.5, 6);
    expect(r.pure).toBeCloseTo(9.1667, 3);
    expect(goldBill({ grams: 10, carat: 22, ratePerGram: 10_000, making: 500, makingIs: "gram", stones: 0, pieces: 0, billed: null }).making).toBe(5_000);
  });
  it("finds the rate hidden in a no-cost EMI", () => {
    const r = emiOrCash({ cash: 56_000, emi: 10_000, months: 6, down: 0, fee: 199, interestGstPct: 18, bankRatePct: 15 });
    const principal = 10_000 * ((1 - 1.0125 ** -6) / 0.0125);
    const gst = (60_000 - principal) * 0.18;
    expect(r.gst).toBeCloseTo(gst, 6);
    expect(r.extra).toBeCloseTo(60_000 + 199 + gst - 56_000, 6);
    // Discounting every payment at the answer gives back what was borrowed.
    const pv = Array.from({ length: 6 }, (_, i) => (10_000 + gst / 6) / (1 + r.yearlyPct! / 100) ** ((i + 1) / 12)).reduce((a, b) => a + b);
    expect(pv).toBeCloseTo(56_000 - 199, 0);
    expect(emiOrCash({ cash: 60_000, emi: 10_000, months: 6, down: 0, fee: 0, interestGstPct: 18, bankRatePct: 0 })).toMatchObject({ extra: 0, yearlyPct: 0 });
  });
  it("counts the months on a credit card", () => {
    const d = { owed: 50_000, monthlyPct: 3.5, gstPct: 18, minPct: 2, minInr: 200, fixed: 5_000 };
    const i = 0.035 * 1.18;
    expect(cardFixed(d).months).toBe(Math.ceil(-Math.log(1 - (50_000 * i) / 5_000) / Math.log(1 + i)));
    expect(cardMinimum(d).months).toBeGreaterThan(100);
    expect(cardFixed({ ...d, fixed: 2_000 }).months).toBeNull();
    expect(cardYearlyPct(d)).toBeCloseTo(62.5, 0);
  });
  it("finds the rise in home prices at which renting and buying are level", () => {
    // All cash, nothing earned or added: the buyer keeps 12 months of rent, so the home may lose exactly that much.
    const plain = { price: 1200, down: 1200, costsPct: 0, loanPct: 0, loanYears: 1, upkeepPct: 0, rent: 10, rentRisePct: 0, savingsPct: 0, years: 1 };
    expect(rentOrBuy(plain).breakEvenPct).toBeCloseTo(-10, 9);
    const x = { price: 8e6, down: 2e6, costsPct: 7, loanPct: 8.5, loanYears: 20, upkeepPct: 1, rent: 22_000, rentRisePct: 5, savingsPct: 5, years: 10 };
    const r = rentOrBuy(x);
    expect(r.homeAt(r.breakEvenPct)).toBeCloseTo(r.renter, 2);
    expect(r.emi).toBeCloseTo(emiOf(6e6, 8.5, 240), 6);
    // Standard balance formula after 120 payments.
    const i = 0.085 / 12;
    expect(r.owed).toBeCloseTo((r.emi * (1 - (1 + i) ** -120)) / i, 2);
    expect(rentOrBuy({ ...x, rent: 44_000 }).breakEvenPct).toBeLessThan(r.breakEvenPct);
  });
  it("shows what a purchase does to ready money", () => {
    const r = afford({ price: 60_000, ready: 200_000, spend: 40_000, emi: 5_500, months: 12 });
    expect([r.before, r.byCash, r.extra]).toEqual([5, 3.5, 6_000]);
    expect(r.byEmi).toBeCloseTo(200_000 / 45_500, 9);
    expect(afford({ price: 300_000, ready: 200_000, spend: 40_000, emi: 0, months: 0 })).toMatchObject({ short: 100_000, byCash: 0, byEmi: null });
  });
});

describe("Budget Day", () => {
  it("tests new rules on the visitor's own gains", () => {
    const now = { shortPct: 20, longPct: 12.5, exempt: 125_000 };
    expect(gainTax({ short: 10_000, long: 225_000 }, now)).toBe(14_500);
    expect(gainTax({ short: 0, long: 100_000 }, now)).toBe(0);
    const g = openGains(sample, analysis, TODAY);
    expect(g.long).toBeGreaterThan(0);
    expect(g.short).toBeGreaterThan(0);
  });
  it("reads an entry written on GitHub, and refuses a broken one", () => {
    const entry = { title: "x", before: "a", after: "b", from: "1 April 2027", touches: ["funds"] };
    expect(budgetSchema.safeParse({ year: "2027-28", expectedOn: "2027-02-01", writtenOn: "2027-02-01", changes: [entry] }).success).toBe(true);
    expect(budgetSchema.safeParse({ year: "2027-28", expectedOn: "2027-02-01", writtenOn: "1 Feb", changes: [] }).success).toBe(false);
    expect(budgetSchema.safeParse({ year: "2027-28", expectedOn: "2027-02-01", writtenOn: "", changes: [{ ...entry, touches: ["everything"] }] }).success).toBe(false);
  });
});

it("saves and reloads everything new", () => {
  const p: Portfolio = { version: 1, settings: DEFAULT_SETTINGS, holdings: [], loans: [{ ...sample.loans![0], first: 5 }], spends: [{ month: "2026-11", amount: 5 }], lastVisit: { on: TODAY, value: -5, flags: ["a"] }, noteSeen: "2026-12", fixes: { a: { state: "accept", on: TODAY } }, events: { job: ["pf"] }, history: [snap("2026-11", 1, 1, 0, ["x"])] };
  expect(portfolioSchema.parse(JSON.parse(JSON.stringify(p)))).toEqual(p);
});

it("nothing new advises, predicts, or pushes people to check daily", () => {
  const files = ["dashboard/Month", "dashboard/LifeEvents", "dashboard/Tools", "dashboard/RedFlags", "pages/pages"].map((f) => readFileSync(`components/${f}.tsx`, "utf8"));
  const strings = [...files.flatMap((s) => s.match(/"[A-Z][^"\n]{12,}"|>[A-Z][^<>{}\n]{12,}</g) ?? []), ...IDEAS.flatMap((x) => [x.title, x.text]), ...LIFE_EVENTS.flatMap((e) => [e.intro, ...e.tasks.flatMap((t) => [t.title, t.why])])];
  expect(strings.length).toBeGreaterThan(250);
  for (const text of strings) for (const re of [...ADVICE, ...PREDICTION, /\bstreak|\bpoints earned|don't miss/i]) expect(text).not.toMatch(re);
  expect(redFlags({ holdings: sample.holdings, loans: [], analysis, settings: sample.settings, prices, today: TODAY }).length).toBeGreaterThan(5);
});
