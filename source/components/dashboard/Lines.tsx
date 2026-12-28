"use client";
import type { ReactNode } from "react";
import { formatDate, formatInrShort, formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";

/** A small history line with a zero mark. Text sits outside the drawing so it stays readable on a phone. */
export function HistoryLine({ points, label, area, color = "var(--ring)" }: { points: readonly { date: string; pct: number }[]; label: string; area?: boolean; color?: string }) {
  const [w, h] = [800, 180];
  const hi = Math.max(0, ...points.map((p) => p.pct));
  const lo = Math.min(0, ...points.map((p) => p.pct));
  const span = hi - lo || 1;
  const from = Date.parse(points[0].date);
  const wide = Date.parse(points[points.length - 1].date) - from || 1;
  const x = (d: string) => ((Date.parse(d) - from) / wide) * w;
  const y = (v: number) => ((hi - v) / span) * h;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p.pct).toFixed(1)}`).join("");
  return (
    <figure className="mt-4">
      <div className="flex gap-3">
        <div aria-hidden className="num flex w-12 shrink-0 flex-col justify-between text-right text-xs text-muted-foreground"><span>{formatPct(hi, 0)}</span><span>{formatPct(lo, 0)}</span></div>
        <svg role="img" aria-label={label} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-36 min-w-0 flex-1 overflow-visible">
          <path d={`M0 ${y(0)}H${w}`} stroke="var(--input)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          {area && <path d={`${path}L${w} ${y(0)}L0 ${y(0)}Z`} fill={color} opacity="0.18" />}
          <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <figcaption className="num ml-15 mt-1.5 flex justify-between text-xs text-muted-foreground"><span>{formatDate(points[0].date)}</span><span>{formatDate(points[points.length - 1].date)}</span></figcaption>
    </figure>
  );
}
export const Figure = ({ label, children, note, className }: { label: string; children: ReactNode; note?: ReactNode; className?: string }) => (
  <div className={className}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="num mt-1 text-2xl font-semibold leading-tight">{children}</dd>{note && <dd className="num text-sm text-muted-foreground">{note}</dd>}</div>
);
/** Two amounts on one scale. */
export function Pair({ rows }: { rows: readonly { label: string; value: number; text: string; color: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return <div className="space-y-4">{rows.map((r) => <div key={r.label}><div className="num flex justify-between gap-3"><span>{r.label}</span><span className="font-semibold">{r.text}</span></div><div aria-hidden className={cn("mt-1.5 h-3 rounded-full")} style={{ width: `${Math.max(1, (r.value / max) * 100)}%`, background: r.color }} /></div>)}</div>;
}

/** Net worth by month. The scale starts near the lowest value, and says so by showing it. */
export function MoneyLine({ points, label }: { points: readonly { date: string; value: number }[]; label: string }) {
  const [w, h] = [800, 160];
  const hi = Math.max(...points.map((p) => p.value));
  const lo = Math.min(...points.map((p) => p.value));
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
  const y = (v: number) => ((hi + pad - v) / (hi - lo + 2 * pad)) * h;
  const from = Date.parse(points[0].date);
  const wide = Date.parse(points[points.length - 1].date) - from || 1;
  const x = (d: string) => ((Date.parse(d) - from) / wide) * w;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`).join("");
  return (
    <figure className="mt-5">
      <div className="flex gap-3">
        <div aria-hidden className="num flex w-16 shrink-0 flex-col justify-between text-right text-xs text-muted-foreground"><span>{formatInrShort(hi)}</span><span>{formatInrShort(lo)}</span></div>
        <svg role="img" aria-label={label} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-32 min-w-0 flex-1 overflow-visible">
          <path d={`${path}L${w} ${h}L0 ${h}Z`} fill="var(--ring)" opacity="0.12" />
          <path d={path} fill="none" stroke="var(--ring)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <figcaption className="num ml-19 mt-1.5 flex justify-between text-xs text-muted-foreground"><span>{formatDate(points[0].date)}</span><span>{formatDate(points[points.length - 1].date)}</span></figcaption>
    </figure>
  );
}
