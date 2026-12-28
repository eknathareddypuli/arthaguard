import { navOn, type FundHistory } from "./marketData";
import type { IsoDate } from "./types";

/** Stamp duty taken from every purchase since July 2020. */
const STAMP_PCT = 0.005;
const STAMP_FROM = "2020-07-01";

/** Units bought by each instalment, at the first NAV on or after its date. Null if the fund has no NAV for one of them. */
export function sipUnits(h: FundHistory, dates: readonly IsoDate[], monthly: number): number[] | null {
  const out: number[] = [];
  for (const d of dates) {
    const next = h.points.find((p) => p.date >= d);
    // The newest instalment may be waiting for its NAV, so the last one before it stands in.
    const nav = next && Date.parse(next.date) - Date.parse(d) <= 10 * 86_400_000 ? next.nav : navOn(h, d);
    if (!nav) return null;
    out.push((monthly * (d >= STAMP_FROM ? 1 - STAMP_PCT / 100 : 1)) / nav);
  }
  return out;
}
