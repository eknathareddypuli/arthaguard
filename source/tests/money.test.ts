import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromBackup, toBackup } from "@/lib/backup";
import { brokerRows, dateIn, mergeShares, readBrokerFile, sharesFrom } from "@/lib/broker";
import { draftCautions, holdingCautions } from "@/lib/cautions";
import { holdingsFromCsv, holdingsToCsv } from "@/lib/csv";
import { addMonths } from "@/lib/dates";
import { fdAfterTax } from "@/lib/fd";
import { holdingTag } from "@/lib/freshness";
import { parseHistory } from "@/lib/marketData";
import { analyzePortfolio, fundLots, instalments, instalmentsSince, uninsuredDeposits } from "@/lib/mathEngine";
import { backupDue, calendarEvents, changeBetween, depositAgainstLoan, emergencyMonths, goalFacts, loanBalance, loanFacts, snapshotOf, toIcs, withSnapshot } from "@/lib/money";
import { createSamplePortfolio, DEFAULT_SETTINGS, fallbackPrices } from "@/lib/samplePortfolio";
import { sectorMix } from "@/lib/shares";
import { sipUnits } from "@/lib/sip";
import type { BankHolding, Holding, Loan, MutualFundHolding, OtherHolding, Portfolio } from "@/lib/types";
import { portfolioSchema } from "@/lib/validation";
import { ADVICE, PREDICTION } from "./helpers/wordingRules";

const TODAY = "2026-12-28";
const prices = { ...fallbackPrices(), nav: {} };
const pf = (holdings: Holding[], more: Partial<Portfolio> = {}): Portfolio => ({ version: 1, settings: { ...DEFAULT_SETTINGS }, holdings, ...more });
const run = (p: Portfolio) => analyzePortfolio(p, prices, TODAY);
const fund = (o: Partial<MutualFundHolding> = {}): MutualFundHolding => ({ id: "f", bucket: "mutualFund", schemeName: "Fund", amfiCode: null, category: "Large Cap", invested: 100_000, currentValue: 130_000, units: null, purchaseDate: "2024-01-05", ...o });
const share = (o: Partial<OtherHolding> = {}): OtherHolding => {
  const h = { id: "x", bucket: "other" as const, kind: "Shares and equity ETFs" as const, name: "Alpha", quantity: 10, buyPrice: 100, lastPrice: 150, priceOn: TODAY, ratePct: null, purchaseDate: "2026-02-01", ...o };
  return { ...h, invested: h.quantity * h.buyPrice, currentValue: h.quantity * h.lastPrice };
};
const fd = (o: Partial<BankHolding> = {}): BankHolding => ({ id: "b", bucket: "bank", bankName: "Bank A", schemeType: "FD", principal: 400_000, ratePct: 7, startDate: "2026-06-01", maturityDate: "2028-06-01", taxSlabPct: null, currentValue: null, originalSubscriber: false, ...o });

describe("SIP dates", () => {
  const sip = (o: Partial<MutualFundHolding> = {}, end: string | null = null, countedTo = TODAY) => fund({ purchaseDate: "2025-01-05", invested: 240_000, currentValue: 264_000, sip: { monthly: 10_000, endDate: end, countedTo }, ...o });
  it("counts instalments, stops at the last one, and notices new ones", () => {
    expect(instalments(sip(), TODAY)).toHaveLength(24);
    expect(instalments(sip({}, "2025-06-30"), TODAY)).toHaveLength(6);
    expect(instalments(sip({ purchaseDate: "2026-10-31" }), TODAY)).toEqual(["2026-10-31", "2026-11-30"]);
    expect(instalmentsSince(sip({}, null, "2026-10-10"), TODAY)).toBe(2);
    expect(instalmentsSince(sip(), TODAY)).toBe(0);
  });
  it("gives a dated yearly return, higher than treating it all as invested on day one", () => {
    const v = run(pf([sip()])).holdings[0];
    // Reference: XIRR solved by hand with bisection below.
    const flows = instalments(sip(), TODAY).map((d) => (Date.parse(TODAY) - Date.parse(d)) / 86_400_000 / 365.25);
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 80; i++) { const r = (lo + hi) / 2; if (flows.reduce((s, y) => s + 10_000 * (1 + r) ** y, 0) < 264_000) lo = r; else hi = r; }
    expect(v.preTaxPct).toBeCloseTo(lo * 100, 3);
    expect(v.preTaxPct).toBeGreaterThan(9);
  });
  it("taxes each instalment on its own date", () => {
    const h = sip();
    const lots = fundLots(h, 264_000, TODAY);
    expect(lots.reduce((s, l) => s + l.value, 0)).toBeCloseTo(264_000, 4);
    // Long-term means bought more than 12 months ago: 5 Jan to 5 Dec 2025, so 12 of 24.
    const short = lots.filter((l) => l.date >= addMonths(TODAY, -12)).reduce((s, l) => s + l.value - l.invested, 0);
    // Long-term gain is under ₹1.25L, so only the short part is taxed at 20%.
    expect(run(pf([h])).holdings[0].taxIfRealised).toBeCloseTo(short * 0.2, 4);
  });
  it("works out units from past NAVs, using the next working day", () => {
    const past = parseHistory("1", { data: [{ date: "05-01-2026", nav: "10" }, { date: "09-02-2026", nav: "20" }] });
    const u = sipUnits(past, ["2026-01-04", "2026-02-07"], 1000)!;
    expect(u[0]).toBeCloseTo(99.995, 6);
    expect(u[1]).toBeCloseTo(49.9975, 6);
    expect(sipUnits(past, ["2025-06-01"], 1000)).toBeNull();
    const lots = fundLots(fund({ purchaseDate: "2026-11-05", invested: 2000, sip: { monthly: 1000, endDate: null, countedTo: TODAY, lots: [30, 10] } }), 4000, TODAY);
    expect(lots.map((l) => l.value)).toEqual([3000, 1000]);
  });
  it("tells the visitor when instalments are missing", () => {
    const h = sip({}, null, "2026-10-10");
    const p = pf([h, fd()]);
    const a = run(p);
    expect(holdingCautions(h, a.holdings[0], { holdings: p.holdings, analysis: a, settings: p.settings, prices, today: TODAY }).map((c) => c.id)).toContain("sipUpdate");
  });
});

describe("shares", () => {
  const ids = (h: Holding, all: Holding[]) => { const p = pf(all); const a = run(p); return holdingCautions(h, a.holdings.find((v) => v.id === h.id)!, { holdings: all, analysis: a, settings: p.settings, prices, today: TODAY }); };
  it("taxes 20% within a year and 12.5% after, above an exemption shared with funds", () => {
    expect(run(pf([share()])).holdings[0].taxIfRealised).toBeCloseTo(100, 6);
    const old = share({ quantity: 1000, buyPrice: 100, lastPrice: 300, purchaseDate: "2024-01-01" });
    expect(run(pf([old])).holdings[0].taxIfRealised).toBeCloseTo(75_000 * 0.125, 4);
    const both = run(pf([old, fund({ invested: 100_000, currentValue: 200_000 })]));
    expect(both.holdings.reduce((s, h) => s + h.taxIfRealised, 0)).toBeCloseTo(175_000 * 0.125, 4);
    // Another person has an exemption of their own.
    const split = run(pf([old, fund({ invested: 100_000, currentValue: 200_000, owner: "Spouse" })]));
    expect(split.holdings.reduce((s, h) => s + h.taxIfRealised, 0)).toBeCloseTo(75_000 * 0.125, 4);
  });
  it("raises every approved caution", () => {
    const a = share({ sector: "IT and software", employer: true, purchaseDate: addMonths(TODAY, -11) });
    const all = [a, share({ id: "y", name: "Beta", sector: "Healthcare", quantity: 5 }), fund(), fd()];
    expect(ids(a, all).map((c) => c.id)).toEqual(expect.arrayContaining(["sector", "employer", "overlap"]));
    expect(ids(share({ quantity: 1000 }), [share({ quantity: 1000 }), fd()]).map((c) => c.id)).toContain("company");
    const soon = share({ purchaseDate: addMonths(TODAY, -12) });
    expect(ids(soon, [soon, fd()]).map((c) => c.id)).toContain("taxDate");
    const etf = share({ sector: "ETF or index fund", quantity: 5000 });
    expect(ids(etf, [etf, fd()]).map((c) => c.id)).not.toContain("company");
  });
  it("adds up two purchases of one company", () => {
    const all = [share({ quantity: 300 }), share({ id: "y", name: "ALPHA Ltd", quantity: 300 }), fd({ principal: 700_000 })];
    expect(ids(all[0], all).find((c) => c.id === "company")?.text).toMatch(/11\.\d%/);
  });
  it("shows the date of the price and marks it after 7 days", () => {
    const now = new Date(`${TODAY}T06:00:00Z`);
    const tag = (priceOn: string) => { const h = share({ priceOn }); return holdingTag(h, run(pf([h])).holdings[0], prices, now); };
    expect(tag("2026-12-21")).toMatchObject({ old: false, text: expect.stringContaining("Price you entered") });
    expect(tag("2026-12-20").old).toBe(true);
  });
  it("shows how much sits in each sector", () => {
    const hs = [share({ sector: "Healthcare", quantity: 30 }), share({ id: "y", name: "B", sector: "Automobiles", quantity: 10 })];
    expect(sectorMix(hs, run(pf(hs)).holdings).rows.map((r) => [r.sector, r.pct])).toEqual([["Healthcare", 75], ["Automobiles", 25]]);
  });
});

describe("broker file", () => {
  const load = (f: string) => { const b = readFileSync(`tests/fixtures/${f}`); return readBrokerFile(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, TODAY); };
  const opt = { months: 20, priceOn: "2026-12-24", owner: "Self" as const, today: TODAY, newId: (() => { let n = 0; return () => `n${n++}`; })() };
  it("reads a Zerodha-style workbook", async () => {
    const f = (await load("zerodha-like.xlsx"))!;
    expect(f.priceOn).toBe("2026-12-24");
    expect(f.rows).toEqual([
      { name: "ALPHABANK", quantity: 50, longQty: 30, buyPrice: 1450.5, lastPrice: 1720, sector: "Banks and finance" },
      { name: "BETA&CO", quantity: 25, longQty: 0, buyPrice: 3600, lastPrice: 3180.25, sector: "IT and software" },
      { name: "NIFTYBEES", quantity: 200, longQty: 200, buyPrice: 235, lastPrice: 262, sector: "ETF or index fund" },
    ]);
    const made = sharesFrom(f.rows, opt);
    expect(made.map((h) => [h.name, h.quantity, h.purchaseDate])).toEqual([["ALPHABANK", 30, addMonths(TODAY, -20)], ["ALPHABANK", 20, addMonths(TODAY, -6)], ["BETA&CO", 25, addMonths(TODAY, -6)], ["NIFTYBEES", 200, addMonths(TODAY, -20)]]);
    expect(portfolioSchema.safeParse(pf(made)).success).toBe(true);
    // Nothing personal from the top of the file is kept.
    expect(JSON.stringify(made)).not.toContain("AB1234");
  });
  it("reads a Groww-style workbook, and says what it skipped", async () => {
    const f = (await load("groww-like.xlsx"))!;
    expect(f.priceOn).toBe("2026-12-24");
    expect(f.rows.map((r) => [r.name, r.quantity, r.buyPrice, r.lastPrice])).toEqual([["GAMMA MOTORS LTD", 12, 640, 700], ["DELTA PHARMA", 5, 1000, 1100]]);
    expect(f.skipped).toEqual(["EPSILON: no quantity"]);
  });
  it("reads a plain CSV and refuses other files", async () => {
    const enc = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
    const f = await readBrokerFile(enc('"Instrument","Qty.","Avg. cost","LTP","Cur. val"\n"ALPHA","10","1,450.00","1,500.50","15,005"\n'), TODAY);
    expect(f?.rows).toEqual([{ name: "ALPHA", quantity: 10, longQty: null, buyPrice: 1450, lastPrice: 1500.5, sector: "Not set" }]);
    expect(await readBrokerFile(enc("hello,world\n1,2\n"), TODAY)).toBeNull();
    expect(brokerRows([], TODAY)).toBeNull();
    await expect(readBrokerFile(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0]).buffer, TODAY)).rejects.toThrow();
  });
  it("finds dates written in the usual ways", () => {
    expect(["as on 27-12-2026", "as of 2026-12-27", "as on 27 Dec 2026", "As on : 27/12/2026"].map((s) => dateIn(`Holdings ${s}`, TODAY))).toEqual(Array(4).fill("2026-12-27"));
    expect(dateIn("as on 27-12-2099", TODAY)).toBeNull();
  });
  it("updates shares already listed and keeps what the visitor corrected", () => {
    const mine = share({ name: "ALPHABANK", quantity: 40, buyPrice: 1400, lastPrice: 1500, purchaseDate: "2023-03-03", sector: "Banks and finance", employer: true });
    const other = share({ id: "o", name: "ALPHABANK", owner: "Spouse" });
    const m = mergeShares([mine, other, fd()], sharesFrom([{ name: "Alphabank", quantity: 50, longQty: 30, buyPrice: 1450.5, lastPrice: 1720, sector: "Not set" }], opt));
    expect([m.added, m.updated, m.holdings.length]).toEqual([0, 1, 3]);
    expect(m.holdings[0]).toMatchObject({ id: "x", quantity: 50, buyPrice: 1450.5, lastPrice: 1720, invested: 72_525, currentValue: 86_000, purchaseDate: "2023-03-03", employer: true });
    expect(m.holdings[1]).toEqual(other);
  });
});

describe("loans, months, goals", () => {
  const loan: Loan = { id: "l", kind: "Home loan", name: "Flat", outstanding: 1_000_000, asOf: TODAY, ratePct: 9, emi: 12_667.58 };
  it("matches the standard EMI table", () => {
    // ₹10L at 9% for 120 months has an EMI of ₹12,667.58 and total interest of ₹5,20,109.
    const f = loanFacts(loan, TODAY);
    expect(f.monthsLeft).toBeLessThanOrEqual(121);
    expect(f.monthsLeft).toBeGreaterThanOrEqual(120);
    expect(f.interestLeft).toBeCloseTo(520_109, -1);
    expect(loanBalance({ ...loan, asOf: addMonths(TODAY, -1) }, TODAY)).toBeCloseTo(1_000_000 * 1.0075 - 12_667.58, 4);
    expect(loanFacts({ ...loan, emi: 5_000 }, TODAY).monthsLeft).toBeNull();
    expect(loanBalance({ ...loan, asOf: "2010-01-01" }, TODAY)).toBe(0);
  });
  it("compares a deposit with a loan in plain rupees", () => {
    const r = depositAgainstLoan(100_000, 4.9, 13);
    expect([r.earns, r.costs, r.gap].map(Math.round)).toEqual([4_900, 13_000, 8_100]);
  });
  it("turns ready money into months", () => {
    const a = run(pf([fd({ schemeType: "Savings", principal: 200_000, startDate: TODAY, maturityDate: null }), fund()]));
    expect(emergencyMonths(a, 50_000)).toBeCloseTo(4, 6);
    expect(emergencyMonths(a, 0)).toBe(0);
  });
  it("adds inflation to a goal and assumes no growth", () => {
    const f = goalFacts({ id: "g", name: "Fees", date: "2036-12-28", costToday: 1_000_000, saved: 200_000 }, 6, TODAY);
    expect(f.futureCost).toBeCloseTo(1_790_848, -3);
    expect(f.gap).toBeCloseTo(f.futureCost - 200_000, 6);
    expect(f.perMonth).toBeCloseTo(f.gap / 120, 6);
  });
  it("works out an FD after tax", () => {
    const f = fdAfterTax({ amount: 100_000, ratePct: 7, years: 1, slabPct: 30, inflationPct: 6 });
    expect(f.interest).toBeCloseTo(7_185.9, 1);
    expect(f.tax).toBeCloseTo(7_185.9 * 0.312, 1);
    expect(f.postTaxPct).toBeCloseTo(4.944, 2);
    expect(f.realPct).toBeCloseTo(-0.996, 2);
  });
});

describe("family", () => {
  it("counts deposit insurance per person and uses each slab", () => {
    expect(uninsuredDeposits([fd({ startDate: TODAY }), fd({ id: "c", startDate: TODAY })], TODAY)).toBeCloseTo(300_000, 6);
    expect(uninsuredDeposits([fd({ startDate: TODAY }), fd({ id: "c", startDate: TODAY, owner: "Spouse" })], TODAY)).toBe(0);
    const p = pf([fd(), fd({ id: "c", owner: "Mother" })]);
    p.settings.slabs = { Mother: 0 };
    const [me, her] = run(p).holdings;
    expect(her.postTaxPct).toBeCloseTo(her.preTaxPct, 9);
    expect(me.postTaxPct).toBeCloseTo(me.preTaxPct * 0.7, 6);
  });
});

describe("coming back", () => {
  const p = pf([share(), fd()]);
  it("splits a change into money added and prices", () => {
    const then = snapshotOf(run(p), 0, "2026-11-20");
    const now = snapshotOf(run(pf([share({ lastPrice: 180 }), fd(), fd({ id: "n", principal: 50_000, startDate: TODAY })])), 10_000, TODAY);
    const c = changeBetween(then, now);
    expect(c.added).toBeCloseTo(50_000, 4);
    expect(c.growth).toBeCloseTo(300, 4);
    expect(c.owed).toBe(10_000);
    expect(withSnapshot([then], now).map((x) => x.month)).toEqual(["2026-11", "2026-12"]);
    expect(withSnapshot([then, { ...now, value: 1 }], now)[1].value).toBe(now.value);
  });
  it("asks for a backup only when there is something to lose", () => {
    expect(backupDue(p, TODAY)).toBe("never");
    expect(backupDue(pf([fd()]), TODAY)).toBeNull();
    expect(backupDue(createSamplePortfolio(TODAY), TODAY)).toBeNull();
    expect(backupDue({ ...p, remindAfter: "2027-01-05" }, TODAY)).toBeNull();
    expect(backupDue({ ...p, exportedOn: "2026-12-10", changedOn: TODAY }, TODAY)).toBeNull();
    expect(backupDue({ ...p, exportedOn: "2026-11-01", changedOn: TODAY }, TODAY)).toBe("old");
    expect(backupDue({ ...p, exportedOn: "2026-11-01", changedOn: "2026-10-01" }, TODAY)).toBeNull();
  });
  it("restores a backup exactly and refuses anything else", () => {
    const whole = { ...createSamplePortfolio(TODAY), history: [snapshotOf(run(p), 5, TODAY)] };
    expect(fromBackup(toBackup(whole))).toEqual(whole);
    expect(fromBackup("{}")).toBeNull();
    expect(fromBackup(toBackup(whole).replace('"principal": 600000', '"principal": "lots"'))).toBeNull();
  });
  it("writes a calendar phones can read, without amounts", () => {
    const s = createSamplePortfolio(TODAY);
    const e = calendarEvents(s.holdings, analyzePortfolio(s, prices, TODAY).holdings, TODAY);
    expect(e.filter((x) => /premium/.test(x.title))).toHaveLength(2);
    const ics = toIcs([...e, { id: "z", date: "2027-01-01", title: `పాలసీ, ${"long ".repeat(30)}` }], new Date("2026-12-28T05:00:00Z"));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0")).toBe(true);
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270101\r\nDTEND;VALUE=DATE:20270102");
    expect(ics).not.toMatch(/₹|6,00,000|600000/);
  });
});

describe("saved data", () => {
  it("still opens a portfolio saved before this version", () => {
    const old = { version: 1, settings: { taxSlabPct: 20, inflationPct: 6, includeCess: true }, holdings: [fd(), fund(), { ...share(), quantity: undefined, buyPrice: undefined, lastPrice: undefined, priceOn: undefined }] };
    expect(portfolioSchema.safeParse(JSON.parse(JSON.stringify(old))).success).toBe(true);
  });
  it("keeps every new field through CSV", () => {
    let n = 0;
    const s = createSamplePortfolio(TODAY).holdings.filter((h) => h.id !== "s-gold");
    const back = holdingsFromCsv(holdingsToCsv(s, TODAY), TODAY, () => s[n++].id);
    expect(back.errors).toEqual([]);
    expect(back.holdings).toEqual(s);
  });
});

it("new screens never advise or predict", () => {
  const files = ["components/dashboard/Plan.tsx", "components/dashboard/ShareMix.tsx", "components/dashboard/Keep.tsx", "components/dashboard/ImportDialog.tsx", "components/dashboard/HoldingForm.tsx", "components/pages/pages.tsx", "components/dashboard/PolicyChecker.tsx"];
  const strings = files.flatMap((f) => readFileSync(f, "utf8").match(/"[A-Z][^"\n]{12,}"|>[A-Z][^<>{}\n]{12,}</g) ?? []);
  const s = createSamplePortfolio(TODAY);
  const a = analyzePortfolio(s, prices, TODAY);
  const ctx = { holdings: s.holdings, analysis: a, settings: s.settings, prices, today: TODAY };
  const cautions = s.holdings.flatMap((h) => [...holdingCautions(h, a.holdings.find((v) => v.id === h.id)!, ctx), ...draftCautions(h, ctx)]).map((c) => c.text);
  expect(strings.length).toBeGreaterThan(60);
  for (const text of [...strings, ...cautions]) for (const re of [...ADVICE, ...PREDICTION]) expect(text).not.toMatch(re);
});
