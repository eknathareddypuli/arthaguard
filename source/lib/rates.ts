import * as z from "zod";
import bundled from "./rates.json";

const rate = z.number().min(0).max(25);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const ratesSchema = z.object({
  smallSavings: z.object({
    period: z.string(), validUntil: day,
    rates: z.object({ poSavings: rate, td1: rate, td2: rate, td3: rate, td5: rate, rd: rate, mis: rate, nsc: rate, kvp: rate, ppf: rate, scss: rate, ssy: rate }),
  }),
  rbiBond: z.object({ period: z.string(), rate }),
  epf: z.object({ period: z.string(), rate }),
  bankFd: z.object({ asOf: day, banks: z.array(z.object({ name: z.string().min(1), type: z.string(), y1: rate, y3: rate, y5: rate })).min(1) }),
});
export type Rates = z.infer<typeof ratesSchema>;

/**
 * The published index.html carries these rates in a readable block near the top, so they can be
 * edited on GitHub without a rebuild. A typing mistake there falls back to the bundled rates.
 */
function load(): Rates {
  try {
    const text = typeof document === "undefined" ? null : document.getElementById("arthaguard-rates")?.textContent;
    if (text) {
      const parsed = ratesSchema.safeParse(JSON.parse(text));
      if (parsed.success) return parsed.data;
      console.warn("The rates block in index.html has a mistake, so built-in rates are used:", parsed.error.issues[0]);
    }
  } catch {
    console.warn("The rates block in index.html is not valid JSON, so built-in rates are used.");
  }
  return ratesSchema.parse(bundled);
}
export const RATES = load();

/** Middle rate across the listed banks for the nearest listed term. */
export function typicalFdRate(years: number, r: Rates = RATES): number {
  const key = years < 2 ? "y1" : years < 4 ? "y3" : "y5";
  const sorted = r.bankFd.banks.map((b) => b[key]).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
