"use client";
import { CalendarClock, ChevronDown, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { reminders, type Caution } from "@/lib/cautions";
import { formatDate } from "@/lib/format";
import { fromNow } from "@/lib/stories";
import type { Holding, PortfolioAnalysis, Severity } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Rich } from "./Rich";

const LEVEL: Record<Severity, { Icon: typeof Info; color: string; word: string; mark: string }> = {
  high: { Icon: TriangleAlert, color: "text-rose-700", word: "High caution", mark: "bg-rose-100 text-rose-900" },
  medium: { Icon: CircleAlert, color: "text-amber-600", word: "Medium caution", mark: "bg-amber-100 text-amber-900" },
  low: { Icon: Info, color: "text-slate-500", word: "Worth knowing", mark: "bg-slate-100 text-slate-700" },
};

/** `fold` keeps a long list behind one small mark, so a page of holdings does not turn into a wall of warnings. */
export function CautionList({ items, fold, tight, className }: { items: readonly Caution[]; fold?: boolean; tight?: boolean; className?: string }) {
  if (!items.length) return null;
  const list = (
    <ul className={cn("max-w-prose", tight ? "min-w-40 space-y-0.5" : "space-y-1.5")}>
      {items.map((c) => {
        const { Icon, color, word } = LEVEL[c.severity];
        return <li key={c.id} className="num flex items-start gap-2 text-sm"><Icon aria-hidden className={cn("mt-[3px] size-4 shrink-0", color)} /><span><span className="sr-only">{word}: </span>{tight ? c.text : <Rich text={c.text} />}</span></li>;
      })}
    </ul>
  );
  if (!fold) return <div className={className}>{list}</div>;
  const top = LEVEL[items[0].severity];
  return (
    <details className={cn("group", className)}>
      <summary className={cn("inline-flex min-h-7 list-none items-center gap-1.5 rounded-full px-2.5 text-sm font-medium [&::-webkit-details-marker]:hidden", top.mark)}>
        <top.Icon aria-hidden className="size-4" />{items[0].severity === "low" ? `${items.length} to know` : `${items.length} caution${items.length === 1 ? "" : "s"}`}<ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-2.5">{list}</div>
    </details>
  );
}

export function Reminders({ holdings, analysis, today }: { holdings: readonly Holding[]; analysis: PortfolioAnalysis; today: string }) {
  const list = reminders(holdings, analysis, today);
  if (!list.length) return null;
  return (
    <Card aria-label="Dates coming up" className="py-4 sm:py-5">
      <CardTitle className="flex items-center gap-2 text-lg"><CalendarClock aria-hidden className="size-5 text-amber-600" />Dates coming up</CardTitle>
      <CardDescription>Maturities and premiums in the next 30 days, and tax dates in the next 45.</CardDescription>
      <ul className="mt-3 divide-y">
        {list.map((r) => (
          <li key={r.id} className="num grid gap-x-6 py-2.5 sm:grid-cols-[9rem_1fr_auto]">
            <span className="font-semibold">{fromNow(r.date, today)}</span><span>{r.label}: {r.text}</span><span className="text-muted-foreground">{formatDate(r.date)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
