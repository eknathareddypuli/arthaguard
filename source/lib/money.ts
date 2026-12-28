/** Loans, emergency months, goals, snapshots and the backup reminder. Pure: today is always passed in. */
import { addDays, addMonths, daysBetween, monthsBetween, yearsBetween } from "./dates";
import type { BucketId, Goal, Holding, HoldingValuation, IsoDate, Loan, Portfolio, PortfolioAnalysis, Snapshot } from "./types";

/** Owed today: monthly interest added, EMI taken off, never below zero. */
export function loanBalance(l: Loan, today: IsoDate): number {
  const n = Math.max(0, monthsBetween(l.asOf, today));
  const r = l.ratePct / 1200;
  let owed = l.outstanding;
  for (let i = 0; i < Math.min(n, 600) && owed > 0; i++) owed = Math.max(0, owed * (1 + r) - l.emi);
  return owed;
}

export interface LoanFacts { owed: number; monthsLeft: number | null; interestLeft: number | null; endsOn: IsoDate | null }

/** monthsLeft is null when the EMI does not cover the interest, or when there is none. */
export function loanFacts(l: Loan, today: IsoDate): LoanFacts {
  const owed = loanBalance(l, today);
  if (owed <= 0) return { owed: 0, monthsLeft: 0, interestLeft: 0, endsOn: null };
  const r = l.ratePct / 1200;
  if (l.emi <= owed * r || l.emi <= 0) return { owed, monthsLeft: null, interestLeft: null, endsOn: null };
  let left = owed;
  let interest = 0;
  let n = 0;
  while (left > 0.005 && n < 1200) { const i = left * r; interest += i; left = Math.max(0, left + i - l.emi); n++; }
  return { owed, monthsLeft: n, interestLeft: interest, endsOn: addMonths(today, n) };
}

/** The same loan with more paid: an extra sum each month, and one payment today. */
export function prepay(l: Loan, extra: number, once: number, today: IsoDate) {
  const now = loanFacts(l, today);
  const owed = Math.max(0, now.owed - once);
  const then = loanFacts({ ...l, outstanding: owed, asOf: today, emi: l.emi + extra }, today);
  const known = now.monthsLeft !== null && then.monthsLeft !== null;
  return { now, then, monthsSaved: known ? now.monthsLeft! - then.monthsLeft! : null, interestSaved: known ? now.interestLeft! - then.interestLeft! : null };
}

/** Money taken out at the start of each month, rising with inflation. Stops counting after 70 years. */
export const LASTS_CAP_YEARS = 70;
export function retirement(r: NonNullable<Portfolio["retirement"]>, inflationPct: number) {
  const monthly = (pct: number) => (1 + pct / 100) ** (1 / 12) - 1;
  const months = Math.round(r.years * 12);
  let pot = r.have;
  for (let i = 0; i < months; i++) pot = pot * (1 + monthly(r.before)) + r.save;
  const atStart = pot;
  const spendThen = r.spend * (1 + inflationPct / 100) ** r.years;
  let spend = spendThen;
  let lasts = 0;
  while (lasts < LASTS_CAP_YEARS * 12 && pot >= spend && spend > 0) { pot = (pot - spend) * (1 + monthly(r.after)); spend *= 1 + monthly(inflationPct); lasts++; }
  return { atStart, spendThen, inTodaysMoney: atStart / (1 + inflationPct / 100) ** r.years, lastsYears: lasts / 12, capped: lasts >= LASTS_CAP_YEARS * 12 };
}

/** Loans are cleared first, then what is left pays the family's spending without the EMIs. No growth or inflation. */
export function coverFacts(life: number, owed: number, emis: number, monthlySpend: number) {
  const afterLoans = Math.max(0, life - owed);
  const spend = Math.max(0, monthlySpend - emis);
  return { afterLoans, spend, years: spend > 0 ? afterLoans / spend / 12 : null, loansLeft: Math.max(0, owed - life) };
}

/** The same rupees for one year, in a deposit and on a loan. */
export function depositAgainstLoan(amount: number, depositPostTaxPct: number, loanPct: number) {
  const earns = (amount * depositPostTaxPct) / 100;
  const costs = (amount * loanPct) / 100;
  return { earns, costs, gap: costs - earns };
}

export const EMERGENCY_MONTHS = { thin: 3, usual: 6 } as const;
export const emergencyMonths = (a: PortfolioAnalysis, monthly: number) => (monthly > 0 ? (a.metrics.totalValueInr * a.metrics.liquidEmergencyPct) / 100 / monthly : 0);

export interface GoalFacts { years: number; futureCost: number; addedByInflation: number; gap: number; perMonth: number | null; readyPct: number }

/** No growth is assumed on what is saved, because nobody knows it. */
export function goalFacts(g: Goal, inflationPct: number, today: IsoDate): GoalFacts {
  const years = Math.max(0, yearsBetween(today, g.date));
  const futureCost = g.costToday * (1 + inflationPct / 100) ** years;
  const gap = Math.max(0, futureCost - g.saved);
  const months = Math.max(0, monthsBetween(today, g.date));
  return { years, futureCost, addedByInflation: futureCost - g.costToday, gap, perMonth: months > 0 ? gap / months : null, readyPct: Math.min(100, (g.saved / futureCost) * 100) };
}

/** Goals with the holdings linked to them counted at today's value. A link to a holding that is gone counts nothing. */
export function linkedGoals(goals: readonly Goal[] | undefined, a: Pick<PortfolioAnalysis, "holdings">): Goal[] {
  const value = new Map(a.holdings.map((v) => [v.id, v.value]));
  return (goals ?? []).map((g) => (g.links?.length ? { ...g, saved: g.saved + g.links.reduce((s, l) => s + ((value.get(l.id) ?? 0) * l.pct) / 100, 0) } : g));
}
/** How much of a holding other goals already use, so one rupee is not promised twice. */
export const pctTaken = (goals: readonly Goal[], holdingId: string, except?: string) => goals.reduce((s, g) => s + (g.id === except ? 0 : (g.links ?? []).filter((l) => l.id === holdingId).reduce((t, l) => t + l.pct, 0)), 0);

/** Interest a loan cost between 1 April and 31 March. Months before the typed balance are worked back from it. */
export function loanInterestInYear(l: Loan, year: number): number {
  const r = l.ratePct / 1200;
  const before = monthsBetween(`${year}-04-01`, l.asOf);
  let owed = l.outstanding;
  if (before > 0) for (let i = 0; i < before; i++) owed = (owed + l.emi) / (1 + r);
  else owed = loanBalance(l, `${year}-04-01`);
  let interest = 0;
  for (let i = 0; i < 12 && owed > 0; i++) { interest += owed * r; owed = Math.max(0, owed * (1 + r) - l.emi); }
  return interest;
}

/* ---------- snapshots ---------- */

export function snapshotOf(a: PortfolioAnalysis, owed: number, today: IsoDate, flags?: string[]): Snapshot {
  return {
    month: today.slice(0, 7), on: today, value: a.metrics.totalValueInr, owed,
    invested: a.buckets.reduce((s, b) => s + b.invested, 0),
    buckets: a.buckets.filter((b) => b.count > 0).map((b) => ({ bucket: b.bucket, value: b.value, invested: b.invested })),
    ...(flags ? { flags } : {}),
  };
}
/** One entry a month: the latest visit in a month replaces the earlier one. */
export const withSnapshot = (history: readonly Snapshot[] | undefined, s: Snapshot): Snapshot[] => [...(history ?? []).filter((x) => x.month !== s.month), s].sort((a, b) => (a.month < b.month ? -1 : 1));

export interface Change { value: number; added: number; growth: number; owed: number }
/** Splits a change into money put in or taken out, and everything else (prices and interest). */
/** `gains` holds profit already taken out by sales. Without it, selling at a profit would look like a fall in prices. */
export function changeBetween(then: Snapshot, now: Snapshot, gains: Partial<Record<BucketId, number>> = {}): Change & { buckets: { bucket: Snapshot["buckets"][number]["bucket"]; value: number; added: number; growth: number }[] } {
  const diff = (a: { value: number; invested: number } | undefined, b: { value: number; invested: number } | undefined, gain: number) => {
    const value = (b?.value ?? 0) - (a?.value ?? 0);
    const added = (b?.invested ?? 0) - (a?.invested ?? 0) - gain;
    return { value, added, growth: value - added };
  };
  const ids = [...new Set([...then.buckets, ...now.buckets].map((b) => b.bucket))];
  return { ...diff(then, now, Object.values(gains).reduce((s, g) => s + g, 0)), owed: now.owed - then.owed, buckets: ids.map((bucket) => ({ bucket, ...diff(then.buckets.find((b) => b.bucket === bucket), now.buckets.find((b) => b.bucket === bucket), gains[bucket] ?? 0) })) };
}

/* ---------- backup ---------- */

const BACKUP_EVERY_DAYS = 30;
/** Quiet until there is something worth losing, and quiet again after "Later". */
export function backupDue(p: Portfolio, today: IsoDate): "never" | "old" | null {
  if (p.holdings.length < 2 || p.holdings.some((h) => h.id.startsWith("s-"))) return null;
  if (p.remindAfter && p.remindAfter > today) return null;
  if (!p.exportedOn) return "never";
  return p.changedOn && p.changedOn > p.exportedOn && daysBetween(p.exportedOn, today) >= BACKUP_EVERY_DAYS ? "old" : null;
}
export const putOff = (today: IsoDate) => addDays(today, 14);

/* ---------- calendar ---------- */

export interface CalendarEvent { id: string; date: IsoDate; title: string }

/** Everything dated in the next two years. Amounts are left out, since calendars often sync elsewhere. */
export function calendarEvents(holdings: readonly Holding[], values: readonly HoldingValuation[], today: IsoDate): CalendarEvent[] {
  const until = addMonths(today, 24);
  const ok = (d: IsoDate) => d >= today && d <= until;
  const out: CalendarEvent[] = [];
  for (const h of holdings) {
    const label = values.find((v) => v.id === h.id)?.label ?? "";
    if (h.bucket === "bank" && h.maturityDate && ok(h.maturityDate)) out.push({ id: `${h.id}-m`, date: h.maturityDate, title: `${label}: ${h.schemeType} matures` });
    if (h.bucket === "insurance") {
      if (ok(h.maturityDate)) out.push({ id: `${h.id}-m`, date: h.maturityDate, title: `${label}: policy matures` });
      for (let i = 0; i < h.premiumYears; i++) { const d = addMonths(h.startDate, i * 12); if (ok(d)) out.push({ id: `${h.id}-p${i}`, date: d, title: `${label}: premium due` }); }
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");
/** RFC 5545 allows 75 bytes a line, so long lines are folded without cutting a character. */
function fold(line: string): string {
  const out: string[] = [];
  let part = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 74) { out.push(part); part = " "; size = 1; }
    part += ch; size += n;
  }
  return [...out, part].join("\r\n");
}
const compact = (d: IsoDate) => d.replace(/-/g, "");

export function toIcs(events: readonly CalendarEvent[], stamp: Date): string {
  const now = stamp.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ArthaGuard//EN", "CALSCALE:GREGORIAN",
    ...events.flatMap((e) => ["BEGIN:VEVENT", `UID:${e.id}@arthaguard`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(addDays(e.date, 1))}`, `SUMMARY:${esc(e.title)}`, "TRANSP:TRANSPARENT",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, "TRIGGER:-P7D", "END:VALARM", "END:VEVENT"]), "END:VCALENDAR"];
  return lines.map(fold).join("\r\n") + "\r\n";
}
