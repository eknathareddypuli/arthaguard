"use client";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { Checkbox } from "@/components/ui/field";
import { cn } from "@/lib/utils";

const SIGNS = [
  "It promises a fixed or guaranteed high return from shares, crypto or trading",
  "It asks you to pay into a personal account or UPI ID, or in crypto",
  "The offer came through WhatsApp, Telegram or a stranger's message",
  "You are told to act today, or to keep it quiet",
  "You earn more by bringing in other people",
  "You cannot find its registration, or were told it does not need one",
  "You must pay a fee or tax before you can take your own money out",
];
const CHECKS = [
  { name: "SEBI Check", what: "Is this UPI ID or bank account really a registered broker, fund or adviser?", url: "https://siportal.sebi.gov.in/intermediary/sebi-check" },
  { name: "SEBI investor support", what: "Is this broker or adviser registered?", url: "https://investor.sebi.gov.in/Investor-support.html" },
  { name: "RBI Sachet", what: "Is this company allowed to take deposits? You can also complain here.", url: "https://sachet.rbi.org.in" },
  { name: "National cybercrime portal", what: "Already paid? Call 1930 at once, then file here.", url: "https://cybercrime.gov.in" },
];

export function ScamCheck() {
  const [on, setOn] = useState<ReadonlySet<number>>(new Set());
  const n = on.size;
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div>
        <h3 className="text-lg font-semibold">Does the offer show any of these signs?</h3>
        <div className="mt-3 space-y-2.5">
          {SIGNS.map((s, i) => <Checkbox key={s} label={s} checked={on.has(i)} onChange={(e) => { const next = new Set(on); if (e.target.checked) next.add(i); else next.delete(i); setOn(next); }} />)}
        </div>
        <p aria-live="polite" className={cn("mt-5 rounded-xl p-4", n ? "bg-rose-100 text-rose-900" : "bg-muted")}>
          {n === 0 ? "Tick what applies. Nothing you tick is saved or sent." : <><strong className="font-semibold">{n} warning sign{n === 1 ? "" : "s"}.</strong> {n === 1 ? "Even one of these is common in frauds." : "Offers with several of these are very often frauds."} Do not pay until an official check below confirms who they are.</>}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">No sign ticked does not prove that an offer is safe.</p>
      </div>
      <div>
        <h3 className="text-lg font-semibold">Check it at the official source</h3>
        <ul className="mt-2 divide-y">
          {CHECKS.map((c) => (
            <li key={c.name}><a href={c.url} target="_blank" rel="noreferrer" className="group flex items-start justify-between gap-4 py-3"><span><span className="font-medium underline decoration-slate-400 underline-offset-4 group-hover:decoration-current">{c.name}</span><span className="block text-sm text-muted-foreground">{c.what}</span></span><ExternalLink aria-hidden className="mt-1 size-4 shrink-0 text-muted-foreground" /></a></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
