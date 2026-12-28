"use client";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { formatInr, formatPct } from "@/lib/format";
import type { BucketId, BucketSummary, HoldingValuation, LiquidityCode, PortfolioAnalysis, RiskRating } from "@/lib/types";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ReturnMelt } from "./Charts";
import { Rich } from "./Rich";
import { BucketDot, bucketName, Return, RiskBadge } from "./shared";

type SortKey = "value" | "preTaxPct" | "postTaxPct" | "realPct" | "risk";
const RISK_ORDER: Record<RiskRating, number> = { Low: 0, Moderate: 1, High: 2, "Very High": 3 };
const COLUMNS: { key: SortKey | null; label: string; right?: boolean }[] = [
  { key: "value", label: "Value and weight", right: true },
  { key: "preTaxPct", label: "Pre-tax", right: true },
  { key: "postTaxPct", label: "Post-tax (est.)", right: true },
  { key: "realPct", label: "After inflation", right: true },
  { key: null, label: "Liquidity" },
  { key: null, label: "Protection" },
  { key: "risk", label: "Risk" },
];
const LIQUIDITY: Record<LiquidityCode, string> = { instant: "Instant", t2: "About T+2", locked: "Locked till maturity" };
const PROTECTION: Record<BucketId, string> = {
  bank: "Bank deposits: DICGC to ₹5L per bank. Schemes: government backed",
  mutualFund: "SEBI regulated, not insured",
  crypto: "Unregulated, no insurance",
  insurance: "IRDAI regulated insurers",
  other: "Varies; open the row to see each",
};

function bucketLiquidity(b: BucketSummary) {
  const parts = (Object.keys(LIQUIDITY) as LiquidityCode[]).filter((c) => b.liquidityPct[c] > 0.05).sort((x, y) => b.liquidityPct[y] - b.liquidityPct[x]);
  return parts.map((c) => (parts.length === 1 ? LIQUIDITY[c] : `${LIQUIDITY[c]} ${Math.round(b.liquidityPct[c])}%`));
}

export function ComparisonTable({ analysis }: { analysis: PortfolioAnalysis }) {
  const [open, setOpen] = useState<ReadonlySet<BucketId>>(new Set());
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "value", desc: true });
  const compare = <T extends BucketSummary | HoldingValuation>(a: T, b: T) => {
    const of = (x: T) => (sort.key === "risk" ? RISK_ORDER[x.risk] : x[sort.key]);
    return (of(a) - of(b)) * (sort.desc ? -1 : 1);
  };
  const toggle = (b: BucketId) => setOpen((s) => { const n = new Set(s); if (!n.delete(b)) n.add(b); return n; });
  const buckets = analysis.buckets.filter((b) => b.count > 0).sort(compare);
  const uninsured = analysis.metrics.uninsuredDepositsInr;

  return (
    <Card id="compare" className="scroll-mt-4">
      <CardTitle>{t("Side by side")}</CardTitle>
      <CardDescription>Open a row to see the holdings inside it. Click a column name to sort.</CardDescription>
      <div className="mt-4 relative overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison table">
        <table className="w-full min-w-[64rem] border-collapse text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th scope="col" className="sticky left-0 bg-card py-2 pr-3 font-medium">Bucket</th>
              {COLUMNS.map((c) => {
                const active = c.key !== null && sort.key === c.key;
                const Arrow = sort.desc ? ArrowDown : ArrowUp;
                return (
                  <th key={c.label} scope="col" aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined} className={cn("whitespace-nowrap px-3 py-2 font-medium", c.right && "text-right")}>
                    {c.key === null ? c.label : (
                      <button type="button" onClick={() => setSort({ key: c.key!, desc: active ? !sort.desc : true })} className={cn("inline-flex min-h-6 items-center gap-1 hover:text-foreground", active && "text-foreground")}>
                        {c.label}<Arrow aria-hidden className={cn("size-3.5", !active && "invisible")} />
                      </button>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {buckets.map((b) => {
              const isOpen = open.has(b.bucket);
              return (
                <Fragment key={b.bucket}>
                  <tr className="border-b align-top">
                    <th scope="row" className="sticky left-0 bg-card py-3 pr-3 text-left">
                      <button type="button" aria-expanded={isOpen} onClick={() => toggle(b.bucket)} className="flex min-h-6 items-center gap-2 text-left sm:whitespace-nowrap text-base font-semibold">
                        <ChevronRight aria-hidden className={cn("size-4 transition-transform", isOpen && "rotate-90")} />
                        <BucketDot bucket={b.bucket} />{bucketName(b.bucket)}
                      </button>
                    </th>
                    <Numbers row={b} strong />
                    <td className="px-3 py-3">{bucketLiquidity(b).map((l) => <span key={l} className="block whitespace-nowrap">{l}</span>)}</td>
                    <td className="max-w-56 px-3 py-3">
                      <Rich text={PROTECTION[b.bucket]} />
                      {b.bucket === "bank" && uninsured > 0 && <span className="num mt-1 block font-medium text-amber-800">{formatInr(uninsured)} is above the insured limit</span>}
                    </td>
                    <td className="px-3 py-3"><RiskBadge risk={b.risk} /></td>
                  </tr>
                  {isOpen && analysis.holdings.filter((h) => h.bucket === b.bucket).sort(compare).map((h) => (
                    <tr key={h.id} className="border-b bg-slate-50 align-top">
                      <th scope="row" className="sticky left-0 max-w-64 bg-slate-50 py-2.5 pl-8 pr-3 text-left font-normal">
                        {h.label}<span className="block text-muted-foreground">{h.subType}</span>
                      </th>
                      <Numbers row={h} star={!h.annualised} />
                      <td className="px-3 py-2.5">{h.liquidityLabel}</td>
                      <td className="px-3 py-2.5">{h.protection}</td>
                      <td className="px-3 py-2.5"><RiskBadge risk={h.risk} /></td>
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-prose text-sm text-muted-foreground">
        <Rich text="Yields look back, not forward. Deposits show their contracted rate; insurance shows the return if kept to maturity; EPF and NPS show the rate you entered; funds, gold, shares and crypto show yearly growth (CAGR) since purchase, or the plain return (marked *) when held under 12 months. Post-tax figures assume a sale today, except original-issue gold bonds, which are shown as held to maturity." />
      </p>
      <div className="mt-6 border-t pt-6"><ReturnMelt analysis={analysis} /></div>
    </Card>
  );
}

function Numbers({ row, strong, star }: { row: BucketSummary | HoldingValuation; strong?: boolean; star?: boolean }) {
  const cell = cn("num px-3 text-right", strong ? "py-3 text-base" : "py-2.5");
  return (
    <>
      <td className={cell}><span className={strong ? "font-semibold" : ""}>{formatInr(row.value)}</span><span className="block text-sm text-muted-foreground">{formatPct(row.weightPct)}</span></td>
      <td className={cell}>{formatPct(row.preTaxPct)}{star && "*"}</td>
      <td className={cell}>{formatPct(row.postTaxPct)}{star && "*"}</td>
      <td className={cell}><Return pct={row.realPct} />{star && "*"}</td>
    </>
  );
}
