"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { formatInr, formatPct } from "@/lib/format";
import { drift, DRIFT_POINTS, MIX_NAMES, mixNow } from "@/lib/mix";
import { MIX_CLASSES, type MixClass, type Portfolio, type PortfolioAnalysis } from "@/lib/types";
import { num } from "./figures";

const COLOR: Record<MixClass, string> = { shares: "var(--bucket-fund)", debt: "var(--bucket-bank)", gold: "var(--bucket-other)", crypto: "var(--bucket-crypto)" };

export function TargetMix({ portfolio, analysis, onSave }: { portfolio: Portfolio; analysis: PortfolioAnalysis; onSave(t: Record<MixClass, number> | undefined): void }) {
  const now = mixNow(portfolio.holdings, analysis.holdings);
  const t = portfolio.target;
  const [v, setV] = useState(() => Object.fromEntries(MIX_CLASSES.map((c) => [c, t ? String(t[c]) : ""])) as Record<MixClass, string>);
  const n = Object.fromEntries(MIX_CLASSES.map((c) => [c, v[c].trim() === "" ? 0 : num(v[c])])) as Record<MixClass, number>;
  const total = MIX_CLASSES.reduce((s, c) => s + n[c], 0);
  const valid = MIX_CLASSES.every((c) => n[c] >= 0 && n[c] <= 100) && Math.abs(total - 100) < 0.01;
  const started = MIX_CLASSES.some((c) => v[c].trim() !== "");
  const same = t && MIX_CLASSES.every((c) => t[c] === n[c]);
  const d = t && now.total > 0 ? drift(now, t) : null;
  if (!now.total) return <Card><CardTitle>My Target Mix</CardTitle><p className="mt-2 text-muted-foreground">Add what you own first.</p></Card>;
  return (
    <Card>
      <CardTitle>My Target Mix</CardTitle>
      <CardDescription>You choose the split. The site shows how far prices have moved you from it, and never suggests one.</CardDescription>
      <div className="mt-5 grid gap-x-12 gap-y-8 lg:grid-cols-[1fr_1.5fr]">
        <form noValidate onSubmit={(e) => { e.preventDefault(); if (valid) onSave(n); }}>
          <fieldset className="grid grid-cols-2 gap-4"><legend className="mb-3 font-semibold">The split you want (%)</legend>{MIX_CLASSES.map((c) => <Field key={c} id={`mx-${c}`} label={MIX_NAMES[c]}>{(a) => <Input {...a} inputMode="decimal" autoComplete="off" value={v[c]} onChange={(e) => setV({ ...v, [c]: e.target.value })} />}</Field>)}</fieldset>
          <p aria-live="polite" className="num mt-3 text-sm text-muted-foreground">{!started ? "Nothing chosen yet." : valid ? "Adds up to 100%." : `Adds up to ${Number.isFinite(total) ? formatPct(total, 0) : "nothing yet"}. It must be 100%.`}</p>
          <div className="mt-3 flex flex-wrap gap-2"><Button type="submit" disabled={!valid || Boolean(same)}>{t ? "Save the new split" : "Save my split"}</Button>{t && <Button variant="outline" onClick={() => { onSave(undefined); setV({ shares: "", debt: "", gold: "", crypto: "" }); }}>Clear it</Button>}</div>
        </form>
        <div className="num">
          <ul className="space-y-5">
            {MIX_CLASSES.filter((c) => now.pct[c] > 0.05 || (t && t[c] > 0)).map((c) => { const gap = t ? now.pct[c] - t[c] : 0; return (
              <li key={c}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="font-semibold">{MIX_NAMES[c]}</span><span>{formatPct(now.pct[c])}{t && <span className="text-muted-foreground"> now, {formatPct(t[c], 0)} wanted</span>}</span></div>
                <div aria-hidden className="relative mt-2 h-3.5 rounded-full bg-muted"><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${now.pct[c]}%`, background: COLOR[c] }} />{t && <span className="absolute -inset-y-1.5 w-0.5 bg-foreground" style={{ left: `min(calc(100% - 2px), ${t[c]}%)` }} />}</div>
                <p className="mt-1.5 text-sm text-muted-foreground">{formatInr(now.by[c])}{t && Math.abs(gap) >= 0.05 && <span className={Math.abs(gap) >= DRIFT_POINTS ? "font-medium text-amber-800" : ""}>. {formatInr((Math.abs(gap) * now.total) / 100)} {gap > 0 ? "over" : "under"} your split, {Math.abs(gap).toFixed(1)} points</span>}</p>
              </li>); })}
          </ul>
          {d && <div aria-live="polite" className="mt-6 border-t pt-4">
            <p className="text-lg font-semibold">{d.off.length === 0 ? `Every part is within ${DRIFT_POINTS} points of your split.` : `${d.off.length} part${d.off.length === 1 ? " is" : "s are"} ${DRIFT_POINTS} points or more away.`}</p>
            {d.off.length > 0 && <p className="mt-1.5">{d.fresh === null ? "You own something you set to 0%, so fresh money alone cannot restore the split." : `With nothing sold, it would take ${formatInr(d.fresh)} of fresh money in the other parts to be back on it.`}</p>}
          </div>}
        </div>
      </div>
      <p className="mt-5 text-sm text-muted-foreground">All your family&apos;s holdings together. {now.guessed ? "Hybrid funds, NPS and ULIPs are split by a typical mix, since the real one is not known here. " : ""}Selling to restore a split can bring tax and exit loads, and may lock in a loss.</p>
    </Card>
  );
}
