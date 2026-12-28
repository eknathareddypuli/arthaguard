import * as z from "zod";
import bundled from "./budget.json";
import type { Holding, Portfolio } from "./types";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Who a change touches. "everyone" is always shown. */
export const TOUCHES = ["everyone", "deposits", "government schemes", "shares", "funds", "crypto", "gold", "insurance", "retirement", "home loan"] as const;
export type Touch = (typeof TOUCHES)[number];
export const budgetSchema = z.object({
  year: z.string(), expectedOn: day, writtenOn: z.union([day, z.literal("")]),
  changes: z.array(z.object({ title: z.string().min(1), before: z.string(), after: z.string(), from: z.string(), touches: z.array(z.enum(TOUCHES)).min(1) })),
});
export type Budget = z.infer<typeof budgetSchema>;

/** Edited on GitHub in the BUDGET block of index.html, like the rates. A mistake falls back to the built-in copy. */
function load(): Budget {
  try {
    const text = typeof document === "undefined" ? null : document.getElementById("arthaguard-budget")?.textContent;
    const parsed = text ? budgetSchema.safeParse(JSON.parse(text)) : null;
    if (parsed?.success) return parsed.data;
    if (parsed) console.warn("The BUDGET block in index.html has a mistake, so it is ignored:", parsed.error.issues[0]);
  } catch { console.warn("The BUDGET block in index.html is not valid JSON, so it is ignored."); }
  return budgetSchema.parse(bundled);
}
export const BUDGET = load();

const GOVT = new Set(["PPF", "SCSS", "SSY", "NSC", "KVP", "MIS", "Post Office TD", "RBI Bond", "SGB"]);
export function touchesOf(p: Pick<Portfolio, "holdings" | "loans">): Set<Touch> {
  const of = (h: Holding): Touch => (h.bucket === "bank" ? (GOVT.has(h.schemeType) ? "government schemes" : "deposits") : h.bucket === "mutualFund" ? "funds" : h.bucket === "crypto" ? "crypto" : h.bucket === "insurance" ? "insurance" : h.kind === "EPF" || h.kind === "NPS" ? "retirement" : h.kind === "Shares and equity ETFs" ? "shares" : "gold");
  return new Set<Touch>(["everyone", ...p.holdings.map(of), ...(p.loans?.some((l) => l.kind === "Home loan") ? ["home loan" as const] : [])]);
}
