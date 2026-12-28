import type { IsoDate } from "./types";

const DAY = 86_400_000;
const utc = (d: IsoDate) => Date.parse(`${d}T00:00:00Z`);

/** Today's calendar date in India, wherever the code runs. */
export function todayInIndia(now = new Date()): IsoDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

export const daysBetween = (from: IsoDate, to: IsoDate) => Math.round((utc(to) - utc(from)) / DAY);
export const yearsBetween = (from: IsoDate, to: IsoDate) => Math.max(0, daysBetween(from, to)) / 365.25;

/** Adds calendar months, clamping to the last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const [y, m, d] = date.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, lastDay));
  return first.toISOString().slice(0, 10);
}

/** Completed calendar months between two dates. */
export function monthsBetween(from: IsoDate, to: IsoDate): number {
  if (utc(to) <= utc(from)) return 0;
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  const guess = (ty - fy) * 12 + (tm - fm);
  return addMonths(from, guess) <= to ? guess : guess - 1;
}

/** Working days (Monday to Friday) after `from`, up to and including `to`. Holidays are not known here. */
export function weekdaysAfter(from: IsoDate, to: IsoDate): number {
  let n = 0;
  for (let t = utc(from) + DAY; t <= utc(to); t += DAY) { const d = new Date(t).getUTCDay(); if (d !== 0 && d !== 6) n++; }
  return n;
}
export const addDays = (d: IsoDate, n: number): IsoDate => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);

export const maxDate = (a: IsoDate, b: IsoDate) => (a > b ? a : b);
export const minDate = (a: IsoDate, b: IsoDate) => (a < b ? a : b);
