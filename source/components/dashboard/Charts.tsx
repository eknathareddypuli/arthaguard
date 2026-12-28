"use client";
import { ChevronRight } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { MOTION_MS, reducedMotion, useSeen } from "@/hooks/useMotion";
import { formatInr, formatInrShort, formatPct } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { BucketId, BucketSummary, PortfolioAnalysis } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BUCKET_ICONS } from "./icons";
import { BUCKETS, bucketName } from "./shared";

const R = 42;
const C = 2 * Math.PI * R;

/** The ring draws itself once. Picking a slice, or its row, opens the holdings inside. */
export function MoneyRing({ analysis }: { analysis: PortfolioAnalysis }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const [open, setOpen] = useState<BucketId | null>(null);
  const mask = useId();
  const rows = analysis.buckets.filter((b) => b.value > 0);
  const picked = rows.find((b) => b.bucket === open);
  let start = 0;
  return (
    <Card>
      <CardTitle>{t("Where the money is")}</CardTitle>
      <div className="mt-5 flex flex-wrap items-start gap-x-8 gap-y-5">
        <div ref={ref} className="relative mx-auto size-52 shrink-0">
          <svg aria-hidden viewBox="0 0 100 100" className="size-full -rotate-90">
            <mask id={mask}><circle cx="50" cy="50" r={R} fill="none" stroke="#fff" strokeWidth="18" strokeDasharray={C} strokeDashoffset={seen ? 0 : C} style={{ transition: "stroke-dashoffset 0.48s cubic-bezier(0.3,0.6,0.2,1)" }} /></mask>
            <g mask={`url(#${mask})`}>
              {rows.map((b) => {
                const length = (b.weightPct / 100) * C;
                const gap = rows.length > 1 ? Math.min(0.9, length / 2) : 0;
                const at = start;
                start += length;
                return (
                  <circle key={b.bucket} cx="50" cy="50" r={R} fill="none" stroke={BUCKETS[b.bucket].color} strokeWidth={open === b.bucket ? 15 : 12}
                    strokeDasharray={`${length - gap} ${C}`} strokeDashoffset={-at} opacity={open && open !== b.bucket ? 0.35 : 1}
                    className="cursor-pointer" style={{ transition: "stroke-width 0.2s, opacity 0.2s" }} onClick={() => setOpen(open === b.bucket ? null : b.bucket)} />
                );
              })}
            </g>
          </svg>
          <div aria-hidden className="pointer-events-none absolute inset-0 grid place-content-center px-12 text-center">
            <span className="num text-2xl font-semibold leading-tight">{picked ? formatPct(picked.weightPct) : analysis.holdings.length}</span>
            <span className="text-xs leading-tight text-muted-foreground">{picked ? bucketName(picked.bucket) : analysis.holdings.length === 1 ? "holding" : "holdings"}</span>
          </div>
        </div>
        <ul className="min-w-56 flex-1 divide-y">
          {rows.map((b) => {
            const Icon = BUCKET_ICONS[b.bucket];
            const isOpen = open === b.bucket;
            return (
              <li key={b.bucket}>
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : b.bucket)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span style={{ color: BUCKETS[b.bucket].color }}><Icon /></span>
                  <span className="min-w-0 flex-1">{bucketName(b.bucket)}<span className="block text-sm text-muted-foreground">{b.count} holding{b.count === 1 ? "" : "s"}</span></span>
                  <span className="num text-right font-semibold">{formatPct(b.weightPct)}<span className="block text-sm font-normal text-muted-foreground">{formatInrShort(b.value)}</span></span>
                  <ChevronRight aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90")} />
                </button>
                {isOpen && (
                  <ul className="settle num mb-3 space-y-1.5 rounded-lg bg-muted px-3 py-2.5 text-sm">
                    {analysis.holdings.filter((h) => h.bucket === b.bucket).sort((x, y) => y.value - x.value).map((h) => (
                      <li key={h.id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{h.label}<span className="text-muted-foreground">, {h.subType}</span></span><span className="shrink-0">{formatInr(h.value)}</span></li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}

const PARTS = [["What you keep", "var(--kept)"], ["Taken by tax", "var(--lost-tax)"], ["Taken by inflation", "var(--lost-inflation)"]] as const;
const HEIGHT = 190;

/** Each bar starts at the full pre-tax return, then tax and inflation take their share. */
export function ReturnMelt({ analysis }: { analysis: PortfolioAnalysis }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!seen) return;
    if (reducedMotion()) return setStage(2);
    const a = setTimeout(() => setStage(1), 250);
    const b = setTimeout(() => setStage(2), 250 + MOTION_MS);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [seen]);
  const rows = analysis.buckets.filter((b) => b.value > 0);
  const top = Math.max(1, ...rows.map((b) => b.preTaxPct));
  const low = Math.min(0, ...rows.map((b) => Math.min(b.realPct, b.postTaxPct, b.preTaxPct)));
  const y = (v: number) => ((top - v) / (top - low)) * HEIGHT;
  /** A block between two values, collapsed towards its upper edge until its stage. */
  const block = (hi: number, lo: number, color: string, show: boolean) => (
    <span className="absolute inset-x-0 rounded-[3px]" style={{ top: y(hi), height: Math.max(0, y(lo) - y(hi) - (hi - lo > 0 ? 1.5 : 0)), background: color, opacity: show ? 1 : 0, transition: `top ${MOTION_MS}ms, height ${MOTION_MS}ms cubic-bezier(0.2,0.7,0.2,1), opacity 0.25s` }} />
  );
  const bar = (b: BucketSummary) => {
    const kept = [b.preTaxPct, b.postTaxPct, b.realPct][stage];
    return (
      <>
        {b.postTaxPct < b.preTaxPct && block(b.preTaxPct, b.postTaxPct, "var(--lost-tax)", stage >= 1)}
        {block(Math.max(b.postTaxPct, b.realPct), Math.min(b.postTaxPct, b.realPct), "var(--lost-inflation)", stage >= 2)}
        {kept > 0 && block(kept, 0, "var(--kept)", true)}
      </>
    );
  };
  return (
    <div>
      <h3 className="text-lg font-semibold">{t("What is left of each return")}</h3>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {PARTS.map(([name, color]) => <li key={name} className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm" style={{ background: color }} />{name}</li>)}
      </ul>
      <div ref={ref} className="mt-5 relative overflow-x-auto">
        <div className={cn("grid", rows.length > 3 && "min-w-[38rem]")} style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }}>
          {rows.map((b) => (
            <div key={b.bucket}>
              <div aria-hidden className="relative" style={{ height: HEIGHT }}>
                <span className="absolute inset-x-0 h-px bg-input" style={{ top: y(0) }} />
                <span className="absolute inset-y-0 left-1/2 w-14 -translate-x-1/2 sm:w-20">{bar(b)}</span>
              </div>
              <dl className="num mt-3 px-1 text-center text-sm">
                <dt className="font-semibold">{BUCKETS[b.bucket].short}</dt>
                <dd className="text-muted-foreground">{formatPct(b.preTaxPct)} before tax</dd>
                <dd className="text-muted-foreground">{formatPct(b.postTaxPct)} after tax</dd>
                <dd className="font-semibold">{formatPct(b.realPct)} after inflation</dd>
              </dl>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-3 max-w-prose text-sm text-muted-foreground">Below the line, inflation took more than the return earned, so buying power shrank.</p>
    </div>
  );
}
