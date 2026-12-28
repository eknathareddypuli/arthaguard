"use client";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";
import { formatInr, formatPct, formatDate } from "@/lib/format";
import { isShare, nameKey, sectorFlagged, sectorMix, SHARE_LIMITS, type Share } from "@/lib/shares";
import type { Holding, PortfolioAnalysis } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props { holdings: readonly Holding[]; analysis: PortfolioAnalysis; today: string; onPrices(h: Share[]): void }
export function ShareMix({ holdings, analysis, today, onPrices }: Props) {
  const [editing, setEditing] = useState(false);
  const { rows, total } = sectorMix(holdings, analysis.holdings);
  if (!rows.length) return null;
  const crossed = rows.filter(sectorFlagged);
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><CardTitle>Where your shares sit</CardTitle><CardDescription>{formatInr(total)} by sector. The line marks {SHARE_LIMITS.sectorPct}%.</CardDescription></div>
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>Update share prices</Button>
      </div>
      <ul className="mt-5 grid gap-x-10 gap-y-4 md:grid-cols-2">
        {rows.map((r) => {
          const on = sectorFlagged(r);
          return (
            <li key={r.sector}>
              <div className="num flex justify-between gap-3"><span>{r.sector === "Not set" ? "Sector not chosen" : r.sector}{r.count > 1 && <span className="text-muted-foreground"> ({r.count})</span>}</span><span><span className="font-semibold">{formatPct(r.pct, 0)}</span> <span className="text-sm text-muted-foreground">{formatInr(r.value)}</span></span></div>
              <div aria-hidden className="relative mt-1.5 h-2.5 rounded-full bg-muted"><span className={cn("absolute inset-y-0 left-0 rounded-full", on && "bg-amber-500")} style={{ width: `${r.pct}%`, background: on ? undefined : "var(--bucket-other)" }} />{r.sector !== "ETF or index fund" && r.sector !== "Not set" && <span className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `${SHARE_LIMITS.sectorPct}%` }} />}</div>
            </li>
          );
        })}
      </ul>
      {crossed.length > 0 && rows.length > 1 && <p className="mt-4 font-medium text-amber-800">{crossed.map((r) => r.sector).join(" and ")} {crossed.length === 1 ? "is" : "are"} above {SHARE_LIMITS.sectorPct}% of your shares. One bad year there would reach a large part of them.</p>}
      <p className="mt-4 text-sm text-muted-foreground">Only shares you hold are counted. Futures, options and intraday trading are not covered here: losses there can be larger than the money put in.</p>
      {editing && <PriceUpdate shares={holdings.filter(isShare)} today={today} onClose={() => setEditing(false)} onSave={(h) => { onPrices(h); setEditing(false); }} />}
    </Card>
  );
}

/** One box a share. Those left as they are keep their old date. */
export function PriceUpdate({ shares, today, onSave, onClose }: { shares: Share[]; today: string; onSave(h: Share[]): void; onClose(): void }) {
  const [v, setV] = useState<Record<string, string>>({});
  // Bought more than once: one price covers every purchase of that share.
  const first = (s: Share) => shares.find((x) => nameKey(x.name) === nameKey(s.name))!.id;
  const num = (s: string) => Number(s.replace(/[₹,\s]/g, ""));
  const bad = (id: string) => Boolean(v[id]?.trim()) && !(num(v[id]) > 0 && num(v[id]) < 1e9);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (shares.some((s) => bad(s.id))) return;
    onSave(shares.filter((s) => v[first(s)]?.trim()).map((s) => ({ ...s, lastPrice: num(v[first(s)]), currentValue: num(v[first(s)]) * s.quantity, priceOn: today })));
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Update share prices" description="Type today's prices from your broker's app, or import its holdings file under Your holdings.">
      <form onSubmit={submit} noValidate>
        <ul className="divide-y">
          {shares.filter((s) => first(s) === s.id).map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-4 py-3">
              <label htmlFor={`sp-${s.id}`} className="min-w-0"><span className="block break-words font-medium">{s.name}</span><span className="num block text-sm text-muted-foreground">₹{s.lastPrice!.toLocaleString("en-IN")} on {s.priceOn && formatDate(s.priceOn)}</span></label>
              <span className="w-36 shrink-0"><Input id={`sp-${s.id}`} inputMode="decimal" autoComplete="off" placeholder="New price" aria-invalid={bad(s.id)} value={v[s.id] ?? ""} onChange={(e) => setV({ ...v, [s.id]: e.target.value })} />{bad(s.id) && <span className="text-xs text-rose-700">Enter a price above 0</span>}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Save prices</Button></div>
      </form>
    </Dialog>
  );
}
