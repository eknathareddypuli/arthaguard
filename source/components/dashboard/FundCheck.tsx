"use client";
import { LoaderCircle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { exitFacts } from "@/lib/compare";
import { addMonths } from "@/lib/dates";
import { baseName, commission, falls, grow, isDirect, lastShared, paysOut, rolling, twin, underwater, YARDSTICKS, yardstickFor, type Buy } from "@/lib/fundCheck";
import { exampleInr, formatDate, formatInr, formatPct } from "@/lib/format";
import { categoryOf, errorText, fundHistory, searchFunds, type FundHistory } from "@/lib/marketData";
import { fundLots, isEquityTaxed, ownerOf } from "@/lib/mathEngine";
import type { Holding, MutualFundHolding, PortfolioAnalysis, Settings } from "@/lib/types";
import { FundSearch } from "./FundSearch";
import { Figure, HistoryLine, Pair } from "./Lines";
import { Return } from "./shared";

const Block = ({ title, lead, children }: { title: string; lead: string; children: ReactNode }) => (
  <section className="border-t pt-6"><h3 className="text-lg font-semibold">{title}</h3><p className="mt-0.5 max-w-prose text-sm text-muted-foreground">{lead}</p><div className="mt-4">{children}</div></section>
);
const Wait = () => <p role="status" className="flex items-center gap-2 text-sm"><LoaderCircle aria-hidden className="size-4 animate-spin" />Loading past NAVs</p>;

/** Loads a fund's history. The key stops an older answer from replacing a newer one. */
function useHistory(code: string | null) {
  const [s, setS] = useState<{ code: string; h?: FundHistory; error?: string } | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!code) return;
    let live = true;
    fundHistory(code).then((h) => live && setS({ code, h }), (e) => live && setS({ code, error: errorText(e) }));
    return () => { live = false; };
  }, [code, again]);
  const mine = s?.code === code ? s : null;
  return { h: mine?.h ?? null, error: mine?.error ?? null, retry: () => { setS(null); setAgain((n) => n + 1); } };
}

interface Props { holdings: readonly Holding[]; analysis: PortfolioAnalysis; settings: Settings; today: string; initialCode?: string }
export function FundCheck({ holdings, analysis, settings, today, initialCode }: Props) {
  const owned = holdings.filter((h): h is MutualFundHolding => h.bucket === "mutualFund" && Boolean(h.amfiCode));
  const [id, setId] = useState(() => owned.find((h) => h.amfiCode === initialCode)?.id ?? owned[0]?.id ?? "other");
  const [other, setOther] = useState<string | null>(null);
  const [years, setYears] = useState("5");
  const [amount, setAmount] = useState("100000");
  const mine = owned.find((h) => h.id === id) ?? null;
  const code = mine ? mine.amfiCode : other;
  const { h, error, retry } = useHistory(code);
  const uncoded = holdings.filter((x) => x.bucket === "mutualFund" && !x.amfiCode).length;
  const n = Number(amount.replace(/[₹,\s]/g, ""));
  const value = mine ? analysis.holdings.find((v) => v.id === mine.id)?.value ?? 0 : 0;
  const buys: Buy[] = mine ? fundLots(mine, value, today).map((l) => ({ date: l.date, amount: l.invested })).filter((b) => b.amount > 0) : [{ date: addMonths(today, -12 * Number(years)), amount: n > 0 ? n : 100_000 }];
  return (
    <>
      <p className="mb-4 max-w-prose">Look at how one fund behaved in the past. Past results do not say what comes next.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="fc-id" label="Fund" className="sm:col-span-2" hint={uncoded ? `${uncoded} of your funds ${uncoded === 1 ? "has" : "have"} no AMFI code, so ${uncoded === 1 ? "it is" : "they are"} not listed. Edit ${uncoded === 1 ? "it" : "them"} and pick the fund by name` : undefined}>
          {(a) => <Select {...a} value={mine ? id : "other"} onChange={(e) => setId(e.target.value)}>{owned.map((x) => <option key={x.id} value={x.id}>{x.schemeName}{ownerOf(x) === "Self" ? "" : ` (${x.owner})`}</option>)}<option value="other">Another fund</option></Select>}
        </Field>
      </div>
      {!mine && (
        <div className="mt-4 space-y-4">
          <FundSearch picked={other ? [other] : []} onPick={(x) => setOther(String(x.schemeCode))} action="Check" pickedText="Checking" closeOnPick />
          {other && <div className="grid max-w-xl gap-4 sm:grid-cols-2"><Field id="fc-a" label="Example amount (₹)">{(a) => <Input {...a} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field><Field id="fc-y" label="Put in">{(a) => <Select {...a} value={years} onChange={(e) => setYears(e.target.value)}>{["1", "3", "5", "10"].map((y) => <option key={y} value={y}>{y} year{y === "1" ? "" : "s"} ago</option>)}</Select>}</Field></div>}
        </div>
      )}
      {code && (
        <div className="mt-6 space-y-8" aria-live="polite">
          {error ? <p className="text-rose-700">{error} <Button variant="outline" size="sm" className="ml-2" onClick={retry}>Try again</Button></p> : !h ? <Wait /> : (
            <>
              {!mine && <p className="font-semibold">{h.name}</p>}
              {paysOut(h.name) ? <p className="rounded-xl bg-amber-100 p-4 text-amber-950">This plan pays money out from time to time, and its NAV drops each time it does. NAVs alone would show it as worse than it was, so these checks work only for growth plans.</p> : (
                <>
                  <Commission key={`c${code}`} h={h} buys={buys} mine={mine} today={today} exit={mine ? (() => { const v = analysis.holdings.find((x) => x.id === mine.id); return v ? { ...exitFacts(mine, v, holdings, settings, today), value: v.value } : null; })() : null} />
                  {isEquityTaxed(mine?.category ?? categoryOf(h.category, h.name).category) && <Against key={`a${code}`} h={h} buys={buys} start={yardstickFor(mine?.category ?? categoryOf(h.category, h.name).category)} own={Boolean(mine)} />}
                  <RollingReturns h={h} />
                  <BadDays h={h} />
                </>
              )}
            </>
          )}
        </div>
      )}
      <p className="mt-8 border-t pt-4 text-sm text-muted-foreground">Worked out from published NAVs (mfapi.in, from AMFI data), before tax and exit load.</p>
    </>
  );
}

function Commission({ h, buys, mine, exit }: { h: FundHistory; buys: Buy[]; mine: MutualFundHolding | null; today: string; exit: { tax: number; costPct: number; value: number } | null }) {
  const [other, setOther] = useState<{ code: string | null; error?: string } | null>(null);
  const [again, setAgain] = useState(0);
  const direct = isDirect(h.name);
  useEffect(() => {
    let live = true;
    // The search returns few results, so the plan is part of the first question.
    const base = baseName(h.name);
    void (async () => {
      try {
        for (const q of [`${base} ${direct ? "regular" : "direct"}`, `${base} ${direct ? "regular" : "direct"} growth`, base]) {
          const t = twin(h.name, await searchFunds(q));
          if (t) return void (live && setOther({ code: String(t.schemeCode) }));
        }
        if (live) setOther({ code: null });
      } catch (e) { if (live) setOther({ code: null, error: errorText(e) }); }
    })();
    return () => { live = false; };
  }, [h.name, direct, again]);
  const { h: twinH, error } = useHistory(other?.code ?? null);
  const r = twinH ? commission(direct ? twinH : h, direct ? h : twinH, buys) : null;
  const problem = other?.error ?? error;
  return (
    <Block title="Commission Check" lead="A regular plan pays a distributor from your money every day. The direct plan holds the same investments without that cost.">
      {problem ? <p className="text-rose-700">{problem} <Button variant="outline" size="sm" className="ml-2" onClick={() => { setOther(null); setAgain((n) => n + 1); }}>Try again</Button></p>
        : !other || (other.code && !twinH) ? <Wait />
          : !other.code ? <p>{direct ? "This is a direct plan, so no distributor commission is taken. Its regular plan could not be found to compare." : "No direct plan with the same name could be found, so the cost cannot be worked out here."}</p>
            : !r ? <p>One of the two plans had no NAV on your first purchase date. Direct plans began in January 2013.</p> : (
              <div className="grid gap-6 md:grid-cols-2">
                <Pair rows={[{ label: "Direct plan", value: r.direct.value, text: formatInr(r.direct.value), color: "var(--bucket-bank)" }, { label: "Regular plan", value: r.regular.value, text: formatInr(r.regular.value), color: "var(--caution)" }]} />
                <div>
                  <p className="num text-lg font-semibold">{direct ? `You are in the direct plan. The regular one would have left ${formatInr(Math.max(0, r.cost))} less.` : `The regular plan has cost ${formatInr(Math.max(0, r.cost))} so far${mine ? "" : " on this example"}.`}</p>
                  {r.yearlyGapPct !== null && <p className="num mt-1">The gap has been about {formatPct(Math.max(0, r.yearlyGapPct), 2)} a year recently, and it grows with the amount.</p>}
                  {!direct && <p className="num mt-3 text-sm text-muted-foreground">Changing plans counts as a sale.{exit && ` Today that could mean about ${formatInr(exit.tax)} in tax and ${formatInr((exit.value * exit.costPct) / 100)} in exit load.`} A distributor may also give you service or advice for the fee.</p>}
                </div>
              </div>
            )}
    </Block>
  );
}

function Against({ h, buys, start, own }: { h: FundHistory; buys: Buy[]; start: string; own: boolean }) {
  const [id, setId] = useState(start);
  const y = YARDSTICKS.find((x) => x.id === id)!;
  const { h: index, error, retry } = useHistory(y.code);
  const on = index ? lastShared(h, index) : null;
  const a = on ? grow(h, buys, on) : null;
  const b = index && on ? grow(index, buys, on) : null;
  const paid = buys.reduce((s, x) => s + x.amount, 0);
  const gap = a && b ? a.value - b.value : 0;
  return (
    <Block title="Against the Index" lead={own ? "The same purchases, on the same dates, in the index instead." : "The same amount, on the same date, in the index instead."}>
      <Field id="ag" label="Compare with" className="mb-5 max-w-xs">{(p) => <Select {...p} value={id} onChange={(e) => setId(e.target.value)}>{YARDSTICKS.map((x) => <option key={x.id} value={x.id}>{x.label}: {x.what}</option>)}</Select>}</Field>
      {error ? <p className="text-rose-700">{error} <Button variant="outline" size="sm" className="ml-2" onClick={retry}>Try again</Button></p> : !index ? <Wait />
        : !a ? <p>This fund has no NAV on the first purchase date. Check the date you entered.</p>
          : !b ? <p>This index has data only from {formatDate(index.points[0].date)}, after the first purchase. Nifty 50 goes back furthest.</p> : (
            <div className="grid gap-6 md:grid-cols-2">
              <Pair rows={[{ label: "This fund", value: a.value, text: formatInr(a.value), color: "var(--bucket-fund)" }, { label: y.label, value: b.value, text: formatInr(b.value), color: "var(--lost-tax)" }]} />
              <div>
                <p className="num text-lg font-semibold">{Math.abs(gap) < paid * 0.005 ? "The two ended about level." : gap > 0 ? `The fund ended ${formatInr(gap)} ahead of the index.` : `The fund ended ${formatInr(-gap)} behind the index.`}</p>
                {a.yearlyPct !== null && b.yearlyPct !== null && <p className="num mt-1"><Return pct={a.yearlyPct} /> a year against <Return pct={b.yearlyPct} />, on {formatInr(paid)} paid in.</p>}
                <p className="mt-3 text-sm text-muted-foreground">Up to {formatDate(a.on)}. Measured with {y.fund}, because index data itself is not free. It is a yardstick here, not a suggestion.</p>
              </div>
            </div>
          )}
    </Block>
  );
}

function RollingReturns({ h }: { h: FundHistory }) {
  const [years, setYears] = useState(3);
  const all = { 3: rolling(h, 3), 5: rolling(h, 5) } as const;
  const r = all[years as 3 | 5];
  return (
    <Block title="Rolling Returns" lead="Today's 3-year return depends on two dates. This looks at every 3-year or 5-year stretch in the fund's life.">
      {!all[3] ? <p>This fund is too new. It needs more than three and a half years of history.</p> : (
        <>
          <fieldset className="flex gap-2"><legend className="sr-only">Length</legend>{[3, 5].map((n) => <Button key={n} variant={years === n ? "default" : "outline"} size="sm" aria-pressed={years === n} disabled={!all[n as 3 | 5]} onClick={() => setYears(n)}>{n} years</Button>)}</fieldset>
          {r && (
            <>
              <dl className="mt-5 grid grid-cols-2 gap-5 lg:grid-cols-4">
                <Figure label="Best" note={`up to ${formatDate(r.best.date)}`}><Return pct={r.best.pct} /></Figure>
                <Figure label="In the middle" note="half were better, half worse"><Return pct={r.middle} /></Figure>
                <Figure label="Worst" note={`up to ${formatDate(r.worst.date)}`}><Return pct={r.worst.pct} /></Figure>
                <Figure label="Stretches that lost money" note={`of ${r.points.length} looked at`}>{formatPct(r.lostShare, 0)}</Figure>
              </dl>
              <HistoryLine points={r.points} label={`Yearly return over each ${years}-year stretch, by the day it ended. Best ${formatPct(r.best.pct)}, worst ${formatPct(r.worst.pct)}.`} />
              <p className="num mt-2 text-sm text-muted-foreground">Yearly return of each {years}-year stretch, by the day it ended. The latest one is {formatPct(r.latest, 1, true)}.</p>
            </>
          )}
        </>
      )}
    </Block>
  );
}

const span = (days: number) => (days < 60 ? `${days} days` : days < 730 ? `${Math.round(days / 30.4)} months` : `${(days / 365.25).toFixed(1)} years`);
function BadDays({ h }: { h: FundHistory }) {
  const list = falls(h);
  const line = underwater(h);
  if (!list.length) return <Block title="Bad Days" lead="The deepest falls, and how long each took to recover."><p>This fund has not fallen 5% from a high since {formatDate(h.points[0].date)}.</p></Block>;
  const worst = list[0];
  return (
    <Block title="Bad Days" lead="The deepest falls from a high, and how long each took to recover.">
      <p className="num text-lg font-semibold">At its worst, {exampleInr(100_000)} became {exampleInr(100_000 * (1 - worst.depthPct / 100))}.</p>
      {line.length > 1 && <HistoryLine area color="var(--caution)" points={line} label={`How far the fund stood below its last high. The deepest was ${formatPct(worst.depthPct)}.`} />}
      <ol className="mt-5 divide-y">
        {list.slice(0, 3).map((f) => (
          <li key={f.peak.date} className="num grid gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[6rem_1fr]">
            <span className="text-xl font-semibold text-rose-700">{formatPct(-f.depthPct)}</span>
            <span>Fell from {formatDate(f.peak.date)} to {formatDate(f.low.date)}, over {span(f.downDays)}. {f.back ? <>Back to the old high on {formatDate(f.back)}, {span(f.backDays)} later.</> : <span className="font-medium text-amber-800">Not back to the old high yet, {span(f.backDays)} on.</span>}</span>
          </li>
        ))}
      </ol>
    </Block>
  );
}
