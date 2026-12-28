"use client";
import { CalendarPlus, Save } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/field";
import { download, toBackup } from "@/lib/backup";
import { formatDate, formatInr } from "@/lib/format";
import { taxEvents } from "@/lib/advanceTax";
import { takenGains } from "@/lib/sales";
import { calendarEvents, changeBetween, toIcs } from "@/lib/money";
import type { Holding, Portfolio, PortfolioAnalysis, Sale, Snapshot } from "@/lib/types";
import { cn } from "@/lib/utils";
import { MoneyLine } from "./Lines";
import { bucketName } from "./shared";

export const saveBackup = (p: Portfolio, today: string) => download(`arthaguard-backup-${today}.json`, [toBackup(p)], "application/json");

export function BackupNotice({ why, last, onSave, onLater }: { why: "never" | "old"; last?: string; onSave(): void; onLater(): void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border bg-card px-5 py-3">
      <p className="min-w-0 max-w-prose">{why === "never" ? "You have no backup yet." : `Your last backup is from ${formatDate(last!)}, and things have changed since.`} <span className="text-muted-foreground">Clearing this browser deletes everything here.</span></p>
      <span className="flex gap-2"><Button size="sm" onClick={onSave}><Save />Save a backup</Button><Button variant="ghost" size="sm" onClick={onLater}>Later</Button></span>
    </div>
  );
}

export function CalendarButton({ holdings, analysis, today, advance }: { holdings: readonly Holding[]; analysis: PortfolioAnalysis; today: string; /** The visitor uses the advance tax planner, so its dates belong here too. */ advance?: boolean }) {
  const events = [...calendarEvents(holdings, analysis.holdings, today), ...(advance ? taxEvents(today) : [])];
  if (!events.length) return null;
  return <Button variant="outline" size="sm" onClick={() => download("arthaguard-dates.ics", [toIcs(events, new Date())], "text/calendar;charset=utf-8")}><CalendarPlus />Add {events.length} date{events.length === 1 ? "" : "s"} to calendar</Button>;
}

const monthName = (s: Snapshot) => new Date(`${s.month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const Signed = ({ n }: { n: number }) => <span className={cn("num", n < -0.5 ? "text-rose-700" : n > 0.5 && "text-emerald-700")}>{n < -0.5 ? "-" : n > 0.5 ? "+" : ""}{formatInr(Math.abs(n))}</span>;

export function ThenAndNow({ history, sales, today }: { history: readonly Snapshot[]; sales?: readonly Sale[]; today: string }) {
  const now = history[history.length - 1];
  const past = history.filter((x) => x.month !== now?.month);
  const [pick, setPick] = useState("");
  if (!now) return null;
  const then = past.find((x) => x.month === pick) ?? past[past.length - 1];
  if (!then) return (
    <Card><CardTitle>Then and now</CardTitle><p className="mt-2 text-muted-foreground">{monthName(now)} is recorded. Come back next month to see what changed, and whether it came from money you added or from prices.</p></Card>
  );
  const c = changeBetween(then, now, takenGains(sales, then.on, now.on));
  const nowText = now.month === today.slice(0, 7) ? "now" : monthName(now);
  return (
    <Card>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><CardTitle>Then and now</CardTitle><CardDescription>One quiet record a month, kept in this browser. Net worth, after loans.</CardDescription></div>
        <Field id="tn" label="Compare with" className="w-52">{(a) => <Select {...a} value={then.month} onChange={(e) => setPick(e.target.value)}>{[...past].reverse().map((s) => <option key={s.month} value={s.month}>{monthName(s)}</option>)}</Select>}</Field>
      </div>
      <p className="num mt-5 text-2xl font-semibold">{formatInr(then.value - then.owed)} <span className="text-base font-normal text-muted-foreground">on {formatDate(then.on)}, then</span> {formatInr(now.value - now.owed)} <span className="text-base font-normal text-muted-foreground">{nowText}</span></p>
      {history.length >= 3 && <MoneyLine points={history.map((s) => ({ date: s.on, value: s.value - s.owed }))} label={`Net worth over ${history.length} monthly records, from ${formatInr(history[0].value - history[0].owed)} to ${formatInr(now.value - now.owed)}`} />}
      <dl className="num mt-4 grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-1.5">
        <dt>Money you put in or took out</dt><dd className="text-right font-medium"><Signed n={c.added} /></dd>
        <dt>Prices and interest</dt><dd className="text-right font-medium"><Signed n={c.growth} /></dd>
        {Math.abs(c.owed) > 0.5 && <><dt>Loans</dt><dd className="text-right font-medium">{formatInr(Math.abs(c.owed))} {c.owed < 0 ? "less owed" : "more owed"}</dd></>}
      </dl>
      <div className="relative mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label="Change by kind">
        <table className="num w-full text-left text-sm">
          <thead><tr className="border-b text-muted-foreground"><th scope="col" className="py-2 pr-4 font-medium">Kind</th><th scope="col" className="py-2 pr-4 text-right font-medium">Put in</th><th scope="col" className="py-2 text-right font-medium">Prices and interest</th></tr></thead>
          <tbody className="divide-y">{c.buckets.map((b) => <tr key={b.bucket}><th scope="row" className="py-2 pr-4 font-medium">{bucketName(b.bucket)}</th><td className="py-2 pr-4 text-right"><Signed n={b.added} /></td><td className="py-2 text-right"><Signed n={b.growth} /></td></tr>)}</tbody>
        </table>
      </div>
    </Card>
  );
}
