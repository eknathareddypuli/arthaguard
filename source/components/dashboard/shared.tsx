"use client";
import { Badge, type Tone } from "@/components/ui/badge";
import { Clock } from "lucide-react";
import { useRolling } from "@/hooks/useMotion";
import { formatPct } from "@/lib/format";
import { t, type Key } from "@/lib/i18n";
import type { BucketId, RiskRating } from "@/lib/types";
import { cn } from "@/lib/utils";

export const BUCKETS: Record<BucketId, { name: Key; short: string; color: string }> = {
  bank: { name: "Bank and govt schemes", short: "Bank and govt", color: "var(--bucket-bank)" },
  mutualFund: { name: "Mutual funds", short: "Mutual funds", color: "var(--bucket-fund)" },
  crypto: { name: "Crypto", short: "Crypto", color: "var(--bucket-crypto)" },
  insurance: { name: "Insurance", short: "Insurance", color: "var(--bucket-insurance)" },
  other: { name: "Retirement, gold, shares", short: "Retirement etc.", color: "var(--bucket-other)" },
};
export const bucketName = (b: BucketId) => t(BUCKETS[b].name);

const RISK_TONE: Record<RiskRating, Tone> = { Low: "good", Moderate: "neutral", High: "warn", "Very High": "bad" };
export const RiskBadge = ({ risk }: { risk: RiskRating }) => <Badge tone={RISK_TONE[risk]}>{t(risk)}</Badge>;

export const BucketDot = ({ bucket }: { bucket: BucketId }) => (
  <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-sm" style={{ background: BUCKETS[bucket].color }} />
);

/** Signed return. Colour only repeats what the sign already says. */
export const Return = ({ pct, className, digits = 1 }: { pct: number; className?: string; digits?: number }) => (
  <span className={cn("num", Number(pct.toFixed(digits)) < 0 ? "text-rose-700" : Number(pct.toFixed(digits)) > 0 && "text-emerald-700", className)}>
    {formatPct(pct, digits, true)}
  </span>
);

/** A number that rolls to its new value. Screen readers get only the final one. */
export function Rolling({ value, format }: { value: number; format(n: number): string }) {
  const shown = useRolling(value);
  return <><span aria-hidden className="num">{format(shown)}</span><span className="sr-only">{format(value)}</span></>;
}

/** Where a value came from and when. Amber, with a clock, once it is older than it should be. */
export const PriceTag = ({ text, old }: { text: string; old: boolean }) => (
  <p className={cn("num text-sm", old ? "font-medium text-amber-800" : "text-muted-foreground")}>{old && <Clock aria-hidden className="mr-1 inline size-3.5 -translate-y-px" />}{text}</p>
);

/** On a phone the tab that a link opened may sit beyond the edge, so the row is scrolled to it once. */
export const showActiveTab = (list: HTMLElement | null) => {
  const on = list?.querySelector<HTMLElement>('[aria-selected="true"]');
  if (list && on) list.scrollLeft = on.offsetLeft - (list.clientWidth - on.offsetWidth) / 2;
};
