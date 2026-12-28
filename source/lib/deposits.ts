/** FD Ladder and Break This FD. Interest is compounded every quarter, as most banks do. */
import { addMonths, yearsBetween } from "./dates";
import { compound, effectiveTaxPct } from "./mathEngine";
import type { IsoDate } from "./types";

const keep = (put: number, value: number, slabPct: number) => value - ((value - put) * effectiveTaxPct(slabPct, true)) / 100;

export interface LadderInput { amount: number; rungs: number; gapMonths: number; y1: number; y3: number; y5: number; slabPct: number; start: IsoDate }
/** A straight line between the three rates typed, flat outside them. */
export function rateFor(years: number, r: Pick<LadderInput, "y1" | "y3" | "y5">): number {
  if (years <= 1) return r.y1;
  if (years >= 5) return r.y5;
  return years <= 3 ? r.y1 + ((r.y3 - r.y1) * (years - 1)) / 2 : r.y3 + ((r.y5 - r.y3) * (years - 3)) / 2;
}
export function ladder(i: LadderInput) {
  const each = i.amount / i.rungs;
  const rows = Array.from({ length: i.rungs }, (_, k) => {
    const months = (k + 1) * i.gapMonths;
    const rate = Math.round(rateFor(months / 12, i) * 100) / 100;
    const value = compound(each, rate, months / 12, 4);
    return { months, rate, on: addMonths(i.start, months), put: each, value, kept: keep(each, value, i.slabPct) };
  });
  const long = rows[rows.length - 1];
  const oneValue = compound(i.amount, long.rate, long.months / 12, 4);
  return { rows, each, average: rows.reduce((s, r) => s + r.rate, 0) / rows.length, one: { rate: long.rate, on: long.on, value: oneValue, kept: keep(i.amount, oneValue, i.slabPct) } };
}

export interface BreakInput { amount: number; ratePct: number; start: IsoDate; maturity: IsoDate; heldRatePct: number; penaltyPct: number; newRatePct: number; slabPct: number }
/** Both paths are measured on the day the present deposit would mature. */
export function breakFd(i: BreakInput, today: IsoDate) {
  const held = yearsBetween(i.start, today);
  const left = yearsBetween(today, i.maturity);
  const paid = Math.max(0, Math.min(i.ratePct, i.heldRatePct) - i.penaltyPct);
  const now = compound(i.amount, i.ratePct, held, 4);
  const out = compound(i.amount, paid, held, 4);
  const stay = compound(i.amount, i.ratePct, held + left, 4);
  const move = compound(out, i.newRatePct, left, 4);
  const [stayKept, moveKept] = [keep(i.amount, stay, i.slabPct), keep(i.amount, move, i.slabPct)];
  return { held, left, paid, lost: now - out, out, stay, move, stayKept, moveKept, gap: moveKept - stayKept, evenRate: left > 0 ? 400 * ((stay / out) ** (1 / (4 * left)) - 1) : null };
}
