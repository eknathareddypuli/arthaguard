/** How old each value is, in words, and when that is old enough for a caution. */
import { daysBetween, todayInIndia, weekdaysAfter } from "./dates";
import { quoteFor } from "./mathEngine";
import { isShare, SHARE_LIMITS } from "./shares";
import type { Holding, HoldingValuation, PriceBook, PriceQuote } from "./types";

export type PriceKind = "nav" | "crypto" | "gold" | "fx";
const HOUR = 3_600_000;
/** NAVs come out once each working day, usually late evening. Three working days allows for a holiday. */
const NAV_GRACE_WEEKDAYS = 3;
const MAX_AGE = { crypto: HOUR, gold: 36 * HOUR, fx: 96 * HOUR };
/** Values typed by hand are worth a second look after this long. */
export const ENTERED_OLD_DAYS = 90;

export function isOld(q: PriceQuote, kind: PriceKind, now: Date): boolean {
  if (!q.price || !q.asOf || q.source === "unavailable") return true;
  if (kind === "nav") return weekdaysAfter(q.asOf, todayInIndia(now)) > NAV_GRACE_WEEKDAYS;
  return now.getTime() - Date.parse(q.asOf) > MAX_AGE[kind];
}

const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
/** "10:36 pm" today, "26 Dec, 10:36 pm" before that. */
export function when(iso: string, now: Date): string {
  if (iso.length === 10) return day(iso);
  return todayInIndia(new Date(iso)) === todayInIndia(now) ? time(iso) : `${day(iso)}, ${time(iso)}`;
}

export interface Tag { text: string; old: boolean }

export function quoteTag(q: PriceQuote, kind: PriceKind, now = new Date()): Tag {
  const old = isOld(q, kind, now);
  if (!q.price || !q.asOf) return { text: "No price found", old: true };
  if (kind === "nav") return { text: `${old ? "Old NAV" : "Latest NAV"}, ${day(q.asOf)}`, old };
  if (q.source === "live" && !old) return { text: kind === "fx" ? `Rate of ${when(q.asOf, now)}` : `Live, ${when(q.asOf, now)}`, old };
  return { text: `${old ? "Old price" : "Saved price"}, ${when(q.asOf, now)}`, old };
}

export function holdingTag(h: Holding, v: HoldingValuation, prices: PriceBook, now = new Date()): Tag {
  if (v.valuedBy === "accrued") return { text: "Worked out to today", old: false };
  const q = quoteFor(h, prices);
  if (h.bucket === "crypto" && !q?.price) return { text: "No price, shown at cost", old: true };
  if (q && v.valuedBy !== "entered") return quoteTag(q, h.bucket === "mutualFund" ? "nav" : h.bucket === "crypto" ? "crypto" : "gold", now);
  if (isShare(h) && h.priceOn) return { text: `Price you entered, ${day(h.priceOn)}`, old: daysBetween(h.priceOn, todayInIndia(now)) > SHARE_LIMITS.priceOldDays };
  if (!h.enteredOn) return { text: "Entered by you", old: false };
  return { text: `Entered by you, ${day(h.enteredOn)}`, old: daysBetween(h.enteredOn, todayInIndia(now)) > ENTERED_OLD_DAYS };
}
