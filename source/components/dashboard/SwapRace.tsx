"use client";
import { useState } from "react";
import { useSeen } from "@/hooks/useMotion";
import { formatInr, formatInrShort } from "@/lib/format";

interface Props { value: number; left: number; stayPct: number; movePct: number; years: number; breakEven: number | null }
const W = 640;
const H = 220;

/** Two paths draw across the years. The point where moving catches up glows once. */
export function SwapRace({ value, left, stayPct, movePct, years, breakEven }: Props) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const cross = breakEven !== null && breakEven > 0 && breakEven <= 40 ? breakEven : null;
  const span = Math.max(years, cross ? cross * 1.25 : 0);
  const stay = (y: number) => value * (1 + stayPct / 100) ** y;
  const move = (y: number) => left * (1 + movePct / 100) ** y;
  const ends = [value, left, stay(span), move(span)];
  const min = Math.min(...ends);
  const max = Math.max(...ends);
  const pad = (max - min || max || 1) * 0.12;
  const px = (y: number) => (y / span) * W;
  const py = (v: number) => H - ((v - min + pad) / (max - min + 2 * pad)) * H;
  const path = (f: (y: number) => number) => Array.from({ length: 49 }, (_, i) => { const y = (i / 48) * span; return `${i ? "L" : "M"}${px(y).toFixed(1)} ${py(f(y)).toFixed(1)}`; }).join("");
  const step = span <= 6 ? 1 : span <= 12 ? 2 : span <= 25 ? 5 : 10;
  const ticks = Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => i * step);
  const shown = at ?? years;
  const line = (f: (y: number) => number, color: string, delay: number) => (
    <g style={seen ? { animation: `draw-x 0.48s ${delay}ms ease-out backwards` } : { opacity: 0 }}>
      <path d={path(f)} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </g>
  );
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(span, Math.max(0, ((e.clientX - r.left) / r.width) * span)));
  };
  return (
    <figure className="mt-5">
      <figcaption className="num flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span>After {shown.toFixed(at === null && Number.isInteger(years) ? 0 : 1)} years:</span>
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-0.5 w-4 bg-muted-foreground" />Stay <strong className="font-semibold">{formatInr(stay(shown))}</strong></span>
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-0.5 w-4" style={{ background: "var(--bucket-bank)" }} />Move <strong className="font-semibold">{formatInr(move(shown))}</strong></span>
      </figcaption>
      <div ref={ref} aria-hidden className="relative mt-3 touch-pan-y" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}>
        <div className="relative h-48 sm:h-56">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="size-full overflow-visible">
          {ticks.map((y) => <line key={y} x1={px(y)} x2={px(y)} y1="0" y2={H} stroke="var(--border)" vectorEffect="non-scaling-stroke" />)}
          <line x1={px(shown)} x2={px(shown)} y1="0" y2={H} stroke="var(--input)" vectorEffect="non-scaling-stroke" />
          {line(stay, "var(--muted-foreground)", 0)}
          {line(move, "var(--bucket-bank)", 120)}
        </svg>
        {cross && seen && (
          <span className="settle absolute size-3 rounded-full border-2 border-card" style={{ left: `${(px(cross) / W) * 100}%`, top: `${(py(stay(cross)) / H) * 100}%`, margin: "-6px 0 0 -6px", background: "var(--caution)", animationDelay: "560ms", boxShadow: "0 0 0 6px color-mix(in srgb, var(--caution) 28%, transparent)" }} />
        )}
        </div>
        <div className="num relative mt-1.5 h-5 text-xs text-muted-foreground">
          {ticks.map((y, i) => <span key={y} className={i === 0 ? "absolute left-0" : "absolute -translate-x-1/2"} style={i === 0 ? undefined : { left: `${Math.min(97, (y / span) * 100)}%` }}>{i === 0 ? "Now" : `${y}y`}</span>)}
        </div>
      </div>
      <p className="sr-only">{cross ? `Moving catches up after ${cross.toFixed(1)} years.` : "The two paths do not cross in this period."} Values run from {formatInrShort(min)} to {formatInrShort(max)}.</p>
    </figure>
  );
}
