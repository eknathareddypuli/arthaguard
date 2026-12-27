"use client";
import { Badge, type Tone } from "@/components/ui/badge";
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
export const Return = ({ pct, className }: { pct: number; className?: string }) => (
  <span className={cn("num", Number(pct.toFixed(1)) < 0 ? "text-rose-700" : Number(pct.toFixed(1)) > 0 && "text-emerald-700", className)}>
    {formatPct(pct, 1, true)}
  </span>
);

/** A number that rolls to its new value. Screen readers get only the final one. */
export function Rolling({ value, format }: { value: number; format(n: number): string }) {
  const shown = useRolling(value);
  return <><span aria-hidden className="num">{format(shown)}</span><span className="sr-only">{format(value)}</span></>;
}
