"use client";
import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatInr, formatPct } from "@/lib/format";
import { t } from "@/lib/i18n";
import { Clock } from "lucide-react";
import { TAX_SLABS, type PortfolioAnalysis, type Settings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { RiskBadge, Rolling } from "./shared";

const Stat = ({ label, note, className, children }: { label: string; note: ReactNode; className?: string; children: ReactNode }) => (
  <div className={cn("p-5 sm:p-6", className)}>
    <dt className="text-sm text-muted-foreground">{label}</dt>
    <dd className="mt-2 text-3xl font-semibold leading-none sm:text-4xl">{children}</dd>
    <dd className="mt-2.5 text-sm text-muted-foreground">{note}</dd>
  </div>
);

export function SummaryBar({ analysis, oldCount, owed }: { analysis: PortfolioAnalysis; oldCount: number; owed: number }) {
  const m = analysis.metrics;
  const invested = analysis.buckets.reduce((s, b) => s + b.invested, 0);
  const real = Number(m.realReturnPct.toFixed(1));
  return (
    <Card className="p-0 sm:p-0" aria-label="Summary">
      <dl className="grid grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:divide-x">
        <Stat className="col-span-2 border-b lg:col-span-1 lg:border-b-0" label={t("Total net worth")} note={<span className="num block space-y-1">
          {owed > 0 && <span className="block"><span className="font-medium text-foreground">{formatInr(m.totalValueInr)}</span> owned, less <a href="#plan/loans" className="underline decoration-slate-400 underline-offset-4">{formatInr(owed)} in loans</a></span>}
          <span className="block">{formatInr(invested)} put in</span>
          {analysis.day && <span className="block"><span className={cn("font-medium", analysis.day.changeInr < -0.5 ? "text-rose-700" : analysis.day.changeInr > 0.5 && "text-emerald-700")}>{analysis.day.changeInr < 0 ? "-" : "+"}{formatInr(Math.abs(analysis.day.changeInr))}</span> since the last prices of {analysis.day.count} holding{analysis.day.count === 1 ? "" : "s"}</span>}
          {oldCount > 0 && <a href="#holdings" onClick={(e) => { e.preventDefault(); document.getElementById("holdings")?.scrollIntoView(); }} className="flex items-center gap-1.5 font-medium text-amber-800 underline decoration-amber-500 underline-offset-4"><Clock aria-hidden className="size-3.5" />Includes {oldCount} old {oldCount === 1 ? "value" : "values"}</a>}
        </span>}>
          <span className="text-5xl tracking-tight sm:text-6xl lg:text-5xl xl:text-6xl"><Rolling value={m.totalValueInr - owed} format={formatInr} /></span>
        </Stat>
        <Stat className="border-r" label={t("Weighted post-tax yield")} note={<span className="num">{formatPct(m.preTaxYieldPct)} before tax</span>}>
          <Rolling value={m.postTaxYieldPct} format={(n) => formatPct(n)} />
        </Stat>
        <Stat label={t("Inflation-adjusted real return")} note={<span className="num">with {formatPct(m.inflationPct)} inflation</span>}>
          <span className={real < 0 ? "text-rose-700" : real > 0 ? "text-emerald-700" : ""}><Rolling value={m.realReturnPct} format={(n) => formatPct(n, 1, true)} /></span>
        </Stat>
        <Stat className="col-span-2 border-t lg:col-span-1 lg:border-t-0" label={t("Overall risk score")} note={t("0 is calm, 100 is extreme")}>
          <span className="flex items-center gap-3"><Rolling value={m.riskScore} format={(n) => String(Math.round(n))} /><RiskBadge risk={analysis.riskRating} /></span>
        </Stat>
      </dl>
    </Card>
  );
}

/** Tries other assumptions on the whole page without saving them. */
export function WhatIf({ saved, trial, onTry, onSave }: { saved: Settings; trial: Settings | null; onTry(s: Settings | null): void; onSave(s: Settings): void }) {
  const s = trial ?? saved;
  const slabs: readonly number[] = TAX_SLABS;
  const change = (part: Partial<Settings>) => {
    const next = { ...s, ...part };
    onTry(next.inflationPct === saved.inflationPct && next.taxSlabPct === saved.taxSlabPct ? null : next);
  };
  const slider = (id: string, label: string, shown: string, props: { min: number; max: number; step: number; value: number }, set: (n: number) => void) => (
    <div className="min-w-0 flex-1 basis-56">
      <div className="flex justify-between gap-3"><label htmlFor={id} className="font-medium">{label}</label><output htmlFor={id} className="num font-semibold">{shown}</output></div>
      <input id={id} type="range" aria-valuetext={shown} className="mt-2 h-6 w-full accent-primary" {...props} onChange={(e) => set(Number(e.target.value))} />
    </div>
  );
  return (
    <Card className="flex flex-wrap items-center gap-x-8 gap-y-4 py-4 sm:py-5" aria-label={t("What if")}>
      <h2 className="text-lg font-semibold">{t("What if")}</h2>
      {slider("wi-inf", t("Inflation"), formatPct(s.inflationPct), { min: 0, max: 12, step: 0.5, value: s.inflationPct }, (n) => change({ inflationPct: n }))}
      {slider("wi-slab", t("Tax slab"), formatPct(s.taxSlabPct, 0), { min: 0, max: slabs.length - 1, step: 1, value: Math.max(0, slabs.indexOf(s.taxSlabPct)) }, (n) => change({ taxSlabPct: slabs[n] }))}
      <div className="flex min-h-9 items-center gap-2 text-sm">
        {trial ? (
          <><Button variant="outline" size="sm" onClick={() => onTry(null)}><RotateCcw />Reset</Button><Button size="sm" onClick={() => onSave(trial)}>Keep these</Button></>
        ) : <span className="text-muted-foreground">Drag to test. Nothing is saved.</span>}
      </div>
    </Card>
  );
}
