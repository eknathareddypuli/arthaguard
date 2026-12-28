"use client";
import { ArrowLeft, CircleAlert, CircleCheck, Info, Pencil, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { redFlags, spreadScore, type RedFlag } from "@/lib/redFlags";
import { formatDate } from "@/lib/format";
import { fixProgress } from "@/lib/rhythm";
import type { FixState, Holding, Portfolio, PortfolioAnalysis, PriceBook, Severity } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Rich } from "./Rich";
import { Rolling } from "./shared";

const LEVELS: [Severity, string, string, typeof Info, string][] = [
  ["high", "High caution", "Look at these first.", TriangleAlert, "text-rose-700"],
  ["medium", "Medium caution", "Worth a look this month.", CircleAlert, "text-amber-600"],
  ["low", "Worth knowing", "No hurry. Good to be aware of.", Info, "text-slate-500"],
];

const STATES: [FixState, string][] = [["look", "I'll look at this"], ["done", "Done"], ["accept", "I accept this"]];

interface Props { onFix(id: string, s: FixState | null): void; portfolio: Portfolio; analysis: PortfolioAnalysis; prices: PriceBook; today: string; onEdit(h: Holding): void }
export function RedFlags({ portfolio, analysis, prices, today, onEdit, onFix }: Props) {
  const { holdings } = portfolio;
  if (!holdings.length) return <Card><CardTitle>Red flags</CardTitle><p className="mt-2 text-muted-foreground">Add what you own first. Every caution then shows up here in one place.</p></Card>;
  const flags = redFlags({ holdings, loans: portfolio.loans ?? [], monthly: portfolio.monthlyExpenses, analysis, settings: portfolio.settings, prices, today });
  const spread = spreadScore(holdings, analysis);
  const fixes = portfolio.fixes ?? {};
  const accepted = (f: RedFlag) => fixes[f.id]?.state === "accept";
  const open = flags.filter((f) => !accepted(f));
  const count = (s: Severity) => open.filter((f) => f.severity === s).length;
  const serious = flags.filter((f) => f.severity !== "low").map((f) => f.id);
  const progress = fixProgress(serious, portfolio.fixes);
  return (
    <div className="space-y-6">
      <a href="#portfolio" className="inline-flex items-center gap-1.5 font-medium underline decoration-slate-400 underline-offset-4"><ArrowLeft aria-hidden className="size-4" />My portfolio</a>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.3fr]">
        <Card>
          <h2 className="wide text-3xl">{count("high") ? `${count("high")} thing${count("high") === 1 ? "" : "s"} to look at first` : "Nothing urgent"}</h2>
          <p className="mt-2 text-muted-foreground">Every caution on the site, worst first. They explain risks. What to do about them is your decision.</p>
          <ul className="mt-5 space-y-2">{LEVELS.map(([s, name, , Icon, color]) => <li key={s}><a href={`#red-${s}`} onClick={(e) => { e.preventDefault(); document.getElementById(`red-${s}`)?.scrollIntoView(); }} className="flex items-center gap-2.5"><Icon aria-hidden className={cn("size-5", color)} /><span className="flex-1 underline decoration-slate-400 underline-offset-4">{name}</span><span className="num text-xl font-semibold">{count(s)}</span></a></li>)}</ul>
          <p className="num mt-5 border-t pt-4">{progress.left === 0 ? "Every high and medium caution is dealt with or accepted." : `${progress.left} high or medium left on your list.`}{progress.looking > 0 && ` You are looking at ${progress.looking}.`}{progress.gone > 0 && <span className="font-medium text-emerald-700"> {progress.gone} you marked {progress.gone === 1 ? "is" : "are"} gone.</span>}</p>
        </Card>
        {spread && (
          <Card>
            <CardTitle>Spread score</CardTitle>
            <CardDescription>How evenly your money is spread out. It says nothing about whether each part is good.</CardDescription>
            <p className="mt-4 text-5xl font-semibold leading-none"><Rolling value={spread.score} format={(n) => String(Math.round(n))} /><span className="text-xl font-normal text-muted-foreground"> of 100</span></p>
            <ul className="mt-5 space-y-3.5">{spread.parts.map((p) => <li key={p.label}><div className="num flex justify-between gap-3"><span className="font-medium">{p.label}</span><span>{Math.round(p.points)} of 33</span></div><div aria-hidden className="mt-1 h-2.5 rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${(p.points / 33.4) * 100}%`, background: "var(--bucket-bank)" }} /></div><p className="num mt-1 text-sm text-muted-foreground">{p.why}</p></li>)}</ul>
            <p className="mt-4 text-sm text-muted-foreground">Three equal parts, by our own simple rule. It is not an industry standard.</p>
          </Card>
        )}
      </div>
      {LEVELS.map(([s, name, lead, Icon, color]) => (
        <section key={s} id={`red-${s}`} className="scroll-mt-4" aria-labelledby={`red-${s}-t`}>
          <Card>
            <h2 id={`red-${s}-t`} className="flex items-center gap-2 text-xl font-semibold"><Icon aria-hidden className={cn("size-5", color)} />{name}</h2>
            <p className="text-sm text-muted-foreground">{lead}</p>
            {count(s) === 0 ? <p className="mt-4 flex items-center gap-2"><CircleCheck aria-hidden className="size-5 text-emerald-600" />None right now.</p> : (
              <ul className="mt-2 divide-y">{open.filter((f) => f.severity === s).map((f) => <Flag key={f.id} f={f} fix={fixes[f.id]} onFix={(x) => onFix(f.id, x)} onEdit={f.holdingId ? () => onEdit(holdings.find((h) => h.id === f.holdingId)!) : undefined} />)}</ul>
            )}
          </Card>
        </section>
      ))}
      {flags.some(accepted) && (
        <details className="rounded-2xl border bg-card p-5 sm:p-6"><summary className="text-lg font-semibold">Accepted by you ({flags.filter(accepted).length})</summary>
          <ul className="mt-2 divide-y">{flags.filter(accepted).map((f) => <Flag key={f.id} f={f} fix={fixes[f.id]} onFix={(x) => onFix(f.id, x)} />)}</ul>
        </details>
      )}
    </div>
  );
}
const Flag = ({ f, fix, onFix, onEdit }: { f: RedFlag; fix?: { state: FixState; on: string }; onFix(s: FixState | null): void; onEdit?: () => void }) => (
  <li className="flex items-start justify-between gap-3 py-3.5">
    <div className="num min-w-0"><h3 className="break-words font-semibold">{f.title}</h3>{f.items.map((t) => <p key={t} className="mt-0.5 max-w-prose text-sm"><Rich text={t} /></p>)}
      <div role="group" aria-label={`Your decision on ${f.title}`} className="mt-2.5 flex flex-wrap gap-2">{STATES.map(([s, name]) => <Button key={s} variant={fix?.state === s ? "default" : "outline"} size="sm" className="h-8" aria-pressed={fix?.state === s} onClick={() => onFix(fix?.state === s ? null : s)}>{name}</Button>)}</div>
      {fix?.state === "done" && <p className="mt-1.5 text-sm font-medium text-amber-800">You marked this done on {formatDate(fix.on)}, but the figures here still show it. They may need updating.</p>}
    </div>
    {onEdit && <Button variant="ghost" size="icon" aria-label={`Edit ${f.title}`} onClick={onEdit}><Pencil /></Button>}
  </li>
);
