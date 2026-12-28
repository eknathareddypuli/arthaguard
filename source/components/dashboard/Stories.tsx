"use client";
import { Check, LockOpen, Percent } from "lucide-react";
import { useState } from "react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { useSeen } from "@/hooks/useMotion";
import { formatDate, formatInr, formatInrShort, formatPct } from "@/lib/format";
import { t } from "@/lib/i18n";
import { fromNow, SCENARIOS, stress, timeline } from "@/lib/stories";
import type { Holding, PortfolioAnalysis } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BUCKETS, bucketName, Rolling } from "./shared";

interface Props { holdings: readonly Holding[]; analysis: PortfolioAnalysis; today: string }

export function StressTest({ holdings, analysis }: Props) {
  const [id, setId] = useState("crypto");
  const r = stress(holdings, analysis.holdings, SCENARIOS.find((s) => s.id === id)!.shock);
  const lost = r.before - r.after;
  const max = Math.max(1, ...r.buckets.map((b) => b.before));
  return (
    <Card>
      <CardTitle>{t("Stress test")}</CardTitle>
      <CardDescription>See how a bad year would reach your money. This is a test, not a forecast.</CardDescription>
      <fieldset className="mt-4 flex flex-wrap gap-2">
        <legend className="sr-only">Scenario</legend>
        {SCENARIOS.map((s) => (
          <label key={s.id} className={cn("cursor-pointer rounded-full border px-3.5 py-1.5 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring", id === s.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
            <input type="radio" name="stress" value={s.id} checked={id === s.id} onChange={() => setId(s.id)} className="sr-only" />{s.label}
          </label>
        ))}
      </fieldset>
      <p className="mt-5 text-sm text-muted-foreground">Your portfolio would be worth</p>
      <p className="mt-1 text-4xl font-semibold leading-none"><Rolling value={r.after} format={formatInr} /></p>
      <p className="num mt-2" aria-live="polite">{lost > 0.5 ? <>{formatInr(lost)} less, a fall of {formatPct((lost / r.before) * 100)}</> : "No change: nothing you own is touched by this."}</p>
      <ul className="mt-5 space-y-3">
        {r.buckets.map((b) => (
          <li key={b.bucket}>
            <div className="flex justify-between gap-3 text-sm"><span>{bucketName(b.bucket)}</span><span className="num">{formatInrShort(b.after)}{b.before - b.after > 0.5 && <span className="text-rose-700"> ({formatPct((b.after / b.before - 1) * 100, 0)})</span>}</span></div>
            <div aria-hidden className="relative mt-1.5 h-2.5" style={{ width: `${(b.before / max) * 100}%` }}>
              <span className="absolute inset-0 rounded-full border border-dashed border-input" />
              <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${b.before > 0 ? (b.after / b.before) * 100 : 0}%`, background: BUCKETS[b.bucket].color, transition: "width 0.45s cubic-bezier(0.2,0.7,0.2,1)" }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">Equity funds fall in full, hybrid funds, ULIPs and NPS in part. Real falls can be larger, and rarely match a neat number.</p>
    </Card>
  );
}

export function Timeline({ holdings, analysis, today, action }: Props & { action?: React.ReactNode }) {
  const [ref, seen] = useSeen<HTMLOListElement>();
  const { reachable, events, undated } = timeline(holdings, analysis.holdings, today);
  const node = (key: string, i: number, icon: React.ReactNode, title: React.ReactNode, body: React.ReactNode, color?: string) => (
    <li key={key} className="relative pb-6 pl-11 last:pb-0" style={{ opacity: seen ? 1 : 0, transition: `opacity 0.3s ${Math.min(i, 8) * 50}ms` }}>
      <span aria-hidden className="absolute left-0 top-0 grid size-8 place-items-center rounded-full border-2 bg-card [&_svg]:size-4" style={{ borderColor: color ?? "var(--primary)" }}>{icon}</span>
      <p className="font-semibold">{title}</p>
      <div className="num text-sm text-muted-foreground">{body}</div>
    </li>
  );
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3"><CardTitle>{t("Lock-in timeline")}</CardTitle>{action}</div>
      <CardDescription>When each part of your money becomes free.</CardDescription>
      <ol ref={ref} className="relative mt-6">
        <span aria-hidden className="absolute bottom-4 left-4 top-2 w-0.5 -translate-x-1/2 bg-border" style={{ transformOrigin: "top", transform: `translateX(-50%) scaleY(${seen ? 1 : 0})`, transition: "transform 0.48s ease-out" }} />
        {node("now", 0, <Check />, "Today", <>{formatInr(reachable)} can be reached within days, at the price on that day</>)}
        {events.map((e, i) => node(e.id, i + 1, e.kind === "tax" ? <Percent /> : <LockOpen />, fromNow(e.date, today), <><span className="text-foreground">{e.label}</span>: {e.what}. {formatDate(e.date)}{e.kind === "free" && <>, worth {formatInr(e.value)} now</>}</>, BUCKETS[e.bucket].color))}
        {undated.length > 0 && node("later", events.length + 1, <LockOpen />, "No fixed date", undated.map((v) => `${v.label} (${v.subType}), ${formatInr(v.value)}`).join("; "))}
      </ol>
    </Card>
  );
}
