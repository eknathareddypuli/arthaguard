"use client";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { useSeen } from "@/hooks/useMotion";
import { formatPct } from "@/lib/format";
import { t, type Key } from "@/lib/i18n";
import { RISK_THRESHOLDS as T } from "@/lib/taxRules";
import type { FlagId, PortfolioAnalysis } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Rolling } from "./shared";

interface Check { id: FlagId; label: Key; value: number | null; limit: number; rule: string; min: number; max: number }

/** The caution line draws first, then the bar grows to meet it. A crossing pulses once. */
export function RiskChecks({ analysis }: { analysis: PortfolioAnalysis }) {
  const [ref, seen] = useSeen<HTMLUListElement>();
  const m = analysis.metrics;
  const checks: Check[] = [
    { id: "cryptoVolatility", label: "Crypto share", value: m.cryptoAllocationPct, limit: T.cryptoAllocationPct, rule: `Caution above ${T.cryptoAllocationPct}%`, min: 0, max: Math.max(50, m.cryptoAllocationPct) },
    { id: "liquidityCrunch", label: "Emergency money", value: m.liquidEmergencyPct, limit: T.liquidEmergencyPct, rule: `Caution below ${T.liquidEmergencyPct}%`, min: 0, max: Math.max(50, m.liquidEmergencyPct) },
    { id: "concentration", label: "Largest single holding", value: m.singleAssetConcentrationPct, limit: T.singleAssetConcentrationPct, rule: `Caution above ${T.singleAssetConcentrationPct}%`, min: 0, max: Math.max(50, m.singleAssetConcentrationPct) },
    { id: "inflationErosion", label: "Deposits after tax and inflation", value: m.fdPostTaxRealReturn, limit: 0, rule: "Caution below 0%", min: -5, max: 5 },
  ];
  return (
    <Card>
      <CardTitle>{t("Risk checks")}</CardTitle>
      <CardDescription>{t("The line on each bar marks where a caution starts.")}</CardDescription>
      <ul ref={ref} className="mt-6 space-y-6">
        {checks.map((c, i) => {
          const on = analysis.flags.find((f) => f.id === c.id)?.triggered ?? false;
          const pos = (v: number) => ((Math.min(c.max, Math.max(c.min, v)) - c.min) / (c.max - c.min)) * 100;
          const from = pos(Math.max(c.min, 0));
          const to = c.value === null ? from : pos(c.value);
          const Icon = on ? TriangleAlert : CircleCheck;
          const wait = i * 70;
          return (
            <li key={c.id}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex items-center gap-1.5 font-medium">
                  <Icon aria-hidden className={cn("size-4 shrink-0 self-center", on ? "text-amber-600" : "text-emerald-600")} />{t(c.label)}
                </span>
                <span className="num text-lg font-semibold">{c.value === null ? "None held" : <Rolling value={c.value} format={(n) => formatPct(n)} />}</span>
              </div>
              <div aria-hidden className="relative mt-2 h-3 rounded-full bg-muted" style={{ animation: on && seen ? `pulse-once 0.48s ${wait + 620}ms ease-out` : undefined }}>
                <div
                  className={cn("absolute inset-y-0 rounded-full", on ? "bg-amber-500" : "bg-emerald-600")}
                  style={{ left: `${Math.min(from, to)}%`, width: seen ? `${Math.abs(to - from)}%` : "0%", transition: `width 0.42s ${wait + 200}ms cubic-bezier(0.2,0.7,0.2,1), left 0.42s ${wait + 200}ms cubic-bezier(0.2,0.7,0.2,1)` }}
                />
                <div className="absolute -inset-y-1.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${pos(c.limit)}%`, transform: `translateX(-50%) scaleY(${seen ? 1 : 0})`, transition: `transform 0.3s ${wait}ms ease-out` }} />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{c.rule}{on && <span className="font-medium text-amber-800"> ({t("crossed")})</span>}</p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
