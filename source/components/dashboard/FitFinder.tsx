"use client";
import { Check, Eye, X } from "lucide-react";
import { useState } from "react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import type { Goal } from "@/lib/catalog";
import { COMFORT, findFits, GOALS, type Comfort } from "@/lib/fitFinder";
import { useFlip } from "@/hooks/useMotion";
import { t } from "@/lib/i18n";
import { RATES } from "@/lib/rates";
import type { Settings } from "@/lib/types";
import { Stale } from "./Explore";
import { Rich } from "./Rich";
import { RiskBadge } from "./shared";

const TOP = 5;

export function FitFinder({ settings, today }: { settings: Settings; today: string }) {
  const [goal, setGoal] = useState<Goal>("growth");
  const [years, setYears] = useState("10");
  const [comfort, setComfort] = useState<Comfort>("some");
  const [age, setAge] = useState("35");
  const [girl, setGirl] = useState(false);
  const [salaried, setSalaried] = useState(true);
  const [all, setAll] = useState(false);
  const y = Number(years);
  const a = Number(age);
  const yearsError = years.trim() && y >= 0.25 && y <= 50 ? undefined : "Enter 0.25 to 50 years";
  const ageError = age.trim() && a >= 18 && a <= 110 ? undefined : "Enter an age from 18 to 110";
  const result = yearsError || ageError ? null : findFits({ goal, years: y, comfort, age: a, girlUnder10: goal === "child" && girl, salaried }, settings);

  const moving = useFlip<HTMLDivElement>(result ? `${all}|${result.fits.map((f) => f.type.id)}|${result.out.map((o) => o.type.id)}` : "");

  return (
    <div ref={moving} className="space-y-6">
      <Card>
        <CardTitle>{t("Find what fits")}</CardTitle>
        <CardDescription>Answer a few questions. You get kinds of investment that match, and the ones that do not, with the reason for each.</CardDescription>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="q-goal" label="What is the money for?">{(p) => <Select {...p} value={goal} onChange={(e) => setGoal(e.target.value as Goal)}>{Object.entries(GOALS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select>}</Field>
          <Field id="q-years" label="When do you need it? (years)" error={yearsError}>{(p) => <Input {...p} inputMode="decimal" value={years} onChange={(e) => setYears(e.target.value)} />}</Field>
          <Field id="q-risk" label="How do you feel about losses?">{(p) => <Select {...p} value={comfort} onChange={(e) => setComfort(e.target.value as Comfort)}>{Object.entries(COMFORT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select>}</Field>
          <Field id="q-age" label="Your age" error={ageError}>{(p) => <Input {...p} inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} />}</Field>
          <Checkbox label="My employer offers EPF" checked={salaried} onChange={(e) => setSalaried(e.target.checked)} />
          {goal === "child" && <Checkbox label="It is for a girl under 10" checked={girl} onChange={(e) => setGirl(e.target.checked)} />}
        </div>
        <p className="mt-4 text-sm text-muted-foreground">Uses your {settings.taxSlabPct}% tax slab and {settings.inflationPct}% inflation from Assumptions. Answers are not saved or sent.</p>
      </Card>

      {result && (
        <>
          <section aria-labelledby="fits">
            <CardTitle id="fits" className="text-xl">Kinds that match your answers</CardTitle>
            <CardDescription>Ordered by how many of your answers each one meets. This is not a recommendation, and it names no product.</CardDescription>
            <div className="mt-3"><Stale until={RATES.smallSavings.validUntil} today={today} /></div>
            {result.fits.length === 0 ? <Card><p>Nothing matches all your answers. A longer time, or accepting some ups and downs, would open more kinds.</p></Card> : (
              <ol className="grid items-start gap-4 lg:grid-cols-2">
                {result.fits.slice(0, all ? undefined : TOP).map((f) => (
                  <li key={f.type.id} data-flip={f.type.id} className="min-w-0 rounded-2xl border bg-card p-5 shadow-lift sm:p-6">
                    <div className="flex items-start justify-between gap-3"><h3 className="text-lg font-semibold leading-snug">{f.type.name}</h3><RiskBadge risk={f.type.risk} /></div>
                    <ul className="mt-3 space-y-1.5">
                      {f.reasons.map((r) => <li key={r} className="flex items-start gap-2"><Check aria-hidden className="mt-1 size-4 shrink-0 text-emerald-700" />{r}</li>)}
                      {f.cautions.map((c) => <li key={c} className="flex items-start gap-2 text-amber-900"><Eye aria-hidden className="mt-1 size-4 shrink-0" />{c}</li>)}
                    </ul>
                    <p className="mt-3 text-sm text-muted-foreground">Lock-in: {f.type.lockText}. <Rich text={`${f.type.protection}.`} /></p>
                  </li>
                ))}
              </ol>
            )}
            {result.fits.length > TOP && <button type="button" className="mt-3 font-medium underline decoration-slate-400 underline-offset-4" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${result.fits.length - TOP} more that match`}</button>}
          </section>
          <Card>
            <CardTitle>Ruled out, and why</CardTitle>
            <ul className="mt-3 divide-y">
              {result.out.map((o) => (
                <li key={o.type.id} data-flip={o.type.id} className="grid gap-x-6 py-2.5 sm:grid-cols-[16rem_1fr]"><span className="flex items-start gap-2 font-medium"><X aria-hidden className="mt-1 size-4 shrink-0 text-slate-500" />{o.type.name}</span><span className="pl-6 text-muted-foreground sm:pl-0">{o.reason}</span></li>
              ))}
            </ul>
          </Card>
          <p className="max-w-prose text-sm text-muted-foreground">These rules look only at the answers above. They do not know your income, loans, insurance or health costs. For a decision that matters, speak to a SEBI-registered investment adviser.</p>
        </>
      )}
    </div>
  );
}
