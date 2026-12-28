/** Reasons to come back about once a month: what changed, what to check, what has been reached. Never about daily prices. */
import { taxEvents, taxYearName, taxYearOf } from "./advanceTax";
import { addDays, addMonths, daysBetween } from "./dates";
import { holdingTag } from "./freshness";
import { fundLots, instalmentsSince } from "./mathEngine";
import { calendarEvents, changeBetween, emergencyMonths, goalFacts, linkedGoals, loanBalance, type CalendarEvent, type Change } from "./money";
import { takenGains } from "./sales";
import { isShare } from "./shares";
import type { FixState, IsoDate, Portfolio, PortfolioAnalysis, PriceBook, Snapshot } from "./types";

export const monthOf = (d: IsoDate) => d.slice(0, 7);
export const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
export const owedBy = (p: Pick<Portfolio, "loans">, today: IsoDate) => (p.loans ?? []).reduce((s, l) => s + loanBalance(l, today), 0);

/* ---------- this month ---------- */

export interface MonthNote { then: Snapshot | null; now: Snapshot | null; change: Change | null; newFlags: string[]; goneFlags: string[]; ahead: CalendarEvent[] }
export function monthNote(p: Portfolio, a: PortfolioAnalysis, today: IsoDate): MonthNote {
  const h = p.history ?? [];
  const now = h.find((s) => s.month === monthOf(today)) ?? null;
  const then = [...h].reverse().find((s) => s.month < monthOf(today)) ?? null;
  const until = addDays(today, 45);
  const [was, is] = [then?.flags, now?.flags];
  return {
    then, now, change: then && now ? changeBetween(then, now, takenGains(p.sales, then.on, now.on)) : null,
    newFlags: was && is ? is.filter((f) => !was.includes(f)) : [], goneFlags: was && is ? was.filter((f) => !is.includes(f)) : [],
    ahead: [...calendarEvents(p.holdings, a.holdings, today), ...(p.advanceTax ? taxEvents(today) : [])].filter((e) => e.date <= until).sort((x, y) => (x.date < y.date ? -1 : 1)),
  };
}

/** Only after a real gap, and never on the same day. */
export function sinceLastVisit(p: Portfolio, net: number, flags: readonly string[], today: IsoDate) {
  const v = p.lastVisit;
  if (!v || v.on >= today) return null;
  const days = daysBetween(v.on, today);
  return { on: v.on, days, ago: days === 1 ? "yesterday" : days < 14 ? `${days} days ago` : days < 60 ? `${Math.round(days / 7)} weeks ago` : `${Math.round(days / 30.4)} months ago`, change: net - v.value, newFlags: flags.filter((f) => !v.flags.includes(f)).length };
}

export interface CheckStep { id: "shares" | "sips" | "values" | "loans" | "spend" | "backup"; title: string; detail: string; done: boolean; ids: string[] }
export function checkUp(p: Portfolio, a: PortfolioAnalysis, prices: PriceBook, today: IsoDate): CheckStep[] {
  const n = (k: number, w: string) => `${k} ${w}${k === 1 ? "" : "s"}`;
  const old = p.holdings.filter((h) => { const v = a.holdings.find((x) => x.id === h.id); return v && holdingTag(h, v, prices, new Date(`${today}T06:00:00Z`)).old && v.valuedBy === "entered"; });
  const shares = old.filter(isShare);
  const values = old.filter((h) => !isShare(h));
  const sips = p.holdings.filter((h) => h.bucket === "mutualFund" && instalmentsSince(h, today) > 0);
  const loans = (p.loans ?? []).filter((l) => daysBetween(l.asOf, today) > 180);
  const spent = p.spends?.some((s) => s.month >= monthOf(addMonths(today, -1)));
  const saved = Boolean(p.exportedOn && daysBetween(p.exportedOn, today) <= 31);
  const steps: (CheckStep | null)[] = [
    p.holdings.some(isShare) ? { id: "shares", title: "Share prices", detail: shares.length ? `${n(shares.length, "price")} older than a week` : "All from the last week", done: !shares.length, ids: shares.map((h) => h.id) } : null,
    p.holdings.some((h) => h.bucket === "mutualFund" && h.sip) ? { id: "sips", title: "SIP instalments", detail: sips.length ? `${n(sips.length, "SIP")} may have new instalments. Did they go through?` : "All counted", done: !sips.length, ids: sips.map((h) => h.id) } : null,
    { id: "values", title: "Values you typed", detail: values.length ? `${n(values.length, "value")} not updated for 90 days` : "None are old", done: !values.length, ids: values.map((h) => h.id) },
    p.loans?.length ? { id: "loans", title: "Loan balances", detail: loans.length ? `${n(loans.length, "balance")} from over six months ago` : "All recent", done: !loans.length, ids: loans.map((l) => l.id) } : null,
    { id: "spend", title: "Last month's spending", detail: spent ? "Noted" : "One rough figure is enough", done: Boolean(spent), ids: [] },
    { id: "backup", title: "Backup", detail: saved ? "Saved this month" : "Clearing this browser deletes everything here", done: saved, ids: [] },
  ];
  return steps.filter((s): s is CheckStep => s !== null);
}

/** The middle of the last three figures, so one wedding or repair does not distort the emergency months. */
export function usualSpend(spends: Portfolio["spends"]): number | undefined {
  const last = (spends ?? []).slice(-3).map((s) => s.amount).sort((a, b) => a - b);
  return last.length ? (last.length === 2 ? (last[0] + last[1]) / 2 : last[Math.floor(last.length / 2)]) : undefined;
}
export const withSpend = (spends: Portfolio["spends"], month: string, amount: number) => [...(spends ?? []).filter((s) => s.month !== month), { month, amount }].sort((a, b) => (a.month < b.month ? -1 : 1));

/* ---------- milestones ---------- */

export interface Milestone { id: string; title: string; reached: boolean; detail: string; progress: number }
/** Safety and progress only. A rise in prices is never a milestone. */
export function milestones(p: Portfolio, a: PortfolioAnalysis, today: IsoDate): Milestone[] {
  const out: Milestone[] = [];
  const add = (id: string, title: string, progress: number, detail: string) => out.push({ id, title, progress: Math.max(0, Math.min(1, progress)), reached: progress >= 1 - 1e-9, detail });
  if (p.monthlyExpenses) {
    const m = emergencyMonths(a, p.monthlyExpenses);
    for (const n of [1, 3, 6]) add(`ready-${n}`, `${n} month${n === 1 ? "" : "s"} of ready money`, m / n, `${m.toFixed(1)} months now`);
  }
  for (const l of p.loans ?? []) if (l.first && l.first > 0) {
    const paid = 1 - loanBalance(l, today) / l.first;
    for (const n of [25, 50, 75, 100]) add(`loan-${l.id}-${n}`, n === 100 ? `${l.name} fully repaid` : `${l.name} ${n}% repaid`, (paid * 100) / n, `${Math.max(0, paid * 100).toFixed(0)}% repaid`);
  }
  for (const g of linkedGoals(p.goals, a)) {
    const f = goalFacts(g, p.settings.inflationPct, today);
    for (const n of [25, 50, 75, 100]) add(`goal-${g.id}-${n}`, n === 100 ? `${g.name} fully set aside` : `${g.name} ${n}% set aside`, f.readyPct / n, `${f.readyPct.toFixed(0)}% of what it would cost then`);
  }
  if (p.holdings.some((h) => h.bucket === "bank")) add("insured", "Every deposit within the ₹5 lakh insurance limit", a.metrics.uninsuredDepositsInr < 1 ? 1 : 0, a.metrics.uninsuredDepositsInr < 1 ? "Nothing above it" : "Some money is above it");
  add("backup", "A backup kept safe", p.exportedOn ? 1 : 0, p.exportedOn ? "Saved" : "None yet");
  add("papers", "Papers noted in the family file", Object.keys(p.where ?? {}).length / Math.max(1, p.holdings.length), `${Object.keys(p.where ?? {}).length} of ${p.holdings.length}`);
  return out;
}
/** What was reached, highest step of each thing only, and the nearest ones ahead. */
export function shownMilestones(all: readonly Milestone[]) {
  const key = (m: Milestone) => m.id.replace(/-(\d+)$/, "");
  const top = new Map<string, Milestone>();
  const next = new Map<string, Milestone>();
  for (const m of all) { if (m.reached) top.set(key(m), m); else if (!next.has(key(m))) next.set(key(m), m); }
  return { reached: [...top.values()], next: [...next.values()].sort((a, b) => b.progress - a.progress).slice(0, 4) };
}

/* ---------- fixes ---------- */

/** "Done" is the visitor's word. If the caution is still there, the list says so. */
export function fixProgress(ids: readonly string[], fixes: Portfolio["fixes"]) {
  const state = (id: string): FixState | null => fixes?.[id]?.state ?? null;
  const gone = Object.entries(fixes ?? {}).filter(([id, f]) => f.state !== "accept" && !ids.includes(id)).length;
  const accepted = ids.filter((id) => state(id) === "accept").length;
  return { left: ids.filter((id) => state(id) !== "accept").length, looking: ids.filter((id) => state(id) === "look").length, still: ids.filter((id) => state(id) === "done").length, accepted, gone };
}

/* ---------- year ---------- */

export interface YearNote { year: number; name: string; from: Snapshot; to: Snapshot; change: ReturnType<typeof changeBetween>; months: number; biggest: { bucket: Snapshot["buckets"][number]["bucket"]; value: number } | null; taxPaid: number | null; spent: number | null; whole: boolean }
/** From the record nearest the start of the tax year to the last one in it. */
export function yearNote(p: Portfolio, year: number, today: IsoDate): YearNote | null {
  const h = p.history ?? [];
  const [start, end] = [`${year}-04`, `${year + 1}-03`];
  const inside = h.filter((s) => s.month >= start && s.month <= end);
  const from = [...h].reverse().find((s) => s.month === `${year}-03`) ?? inside[0];
  const to = inside[inside.length - 1];
  if (!from || !to || from.month === to.month) return null;
  const change = changeBetween(from, to, takenGains(p.sales, from.on, to.on));
  const biggest = [...change.buckets].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0] ?? null;
  const spends = (p.spends ?? []).filter((s) => s.month >= start && s.month <= end);
  return {
    year, name: taxYearName(year), from, to, change, months: inside.length, biggest: biggest && Math.abs(biggest.value) > 0.5 ? biggest : null,
    taxPaid: p.advanceTax?.year === year ? p.advanceTax.paid + p.advanceTax.tds : null,
    spent: spends.length ? spends.reduce((s, x) => s + x.amount, 0) : null, whole: today > `${year + 1}-03-31`,
  };
}
export function yearsRecorded(p: Portfolio, today: IsoDate): number[] {
  const now = taxYearOf(today);
  return [...new Set((p.history ?? []).map((s) => taxYearOf(`${s.month}-15`)))].filter((y) => y <= now && yearNote(p, y, today)).sort((a, b) => b - a);
}

/* ---------- season ---------- */

export interface Season { id: string; title: string; text: string; href: string; link: string }
export function season(today: IsoDate): Season | null {
  const md = today.slice(5);
  const between = (a: string, b: string) => md >= a && md <= b;
  if (between("01-20", "02-28")) return { id: "budget", title: "Budget season", text: "See which tax rules touch what you own, and test a change on your own figures.", href: "#budget", link: "Open Budget Day" };
  if (between("03-01", "03-31")) return { id: "march", title: "The tax year ends on 31 March", text: "The last advance tax date is 15 March.", href: "#plan/tax", link: "Open the tax planner" };
  if (between("06-01", "07-31")) return { id: "return", title: "Tax return season", text: "A list of the papers your own holdings call for, with the figures already worked out.", href: "#return", link: "Open the filing helper" };
  if (between("04-10", "05-31") || between("10-01", "11-25")) return { id: "gold", title: "Gold and wedding season", text: "Check a jeweller's bill before you pay it.", href: "gold-bill-check/", link: "Open the gold bill check" };
  if (between("04-01", "04-09")) return { id: "year", title: "A new tax year has begun", text: "Look back at the one that ended.", href: "#year", link: "Open Year in Money" };
  return null;
}

/* ---------- gains, for Budget Day and the return ---------- */

export function openGains(p: Portfolio, a: PortfolioAnalysis, today: IsoDate) {
  let [short, long] = [0, 0];
  const yearAgo = addMonths(today, -12);
  for (const h of p.holdings) {
    const v = a.holdings.find((x) => x.id === h.id);
    if (!v || (h.owner && h.owner !== "Self")) continue;
    if (h.bucket === "mutualFund" && h.category !== "Debt" && h.category !== "Other Hybrid") for (const l of fundLots(h, v.value, today)) { if (l.date < yearAgo) long += l.value - l.invested; else short += l.value - l.invested; }
    if (h.bucket === "other" && h.kind === "Shares and equity ETFs") { if (h.purchaseDate < yearAgo) long += v.value - v.invested; else short += v.value - v.invested; }
  }
  return { short: Math.max(0, short), long: Math.max(0, long) };
}
export interface GainRules { shortPct: number; longPct: number; exempt: number }
export const gainTax = (g: { short: number; long: number }, r: GainRules) => (g.short * r.shortPct) / 100 + (Math.max(0, g.long - r.exempt) * r.longPct) / 100;
