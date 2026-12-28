"use client";
import { Check, CircleAlert, ExternalLink, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { breakFd, ladder } from "@/lib/deposits";
import { addMonths } from "@/lib/dates";
import { exampleInr, formatDate, formatPct } from "@/lib/format";
import { HEALTH, judge, roomCut, type Mark } from "@/lib/health";
import { RATES, typicalFdRate } from "@/lib/rates";
import { regimes, REGIME, type Age } from "@/lib/regime";
import { TAX_RULES } from "@/lib/taxRules";
import { TAX_SLABS, type BankHolding } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Big, Row, Rows, Split, useBoxes } from "./parts";

/* ---------- old or new regime ---------- */

export function RegimeTool() {
  const f = useBoxes({ salary: "1500000", other: "", c80: "", health: "", hra: "", homeInterest: "", nps: "", more: "", employerNps: "", age: "under60" }, "rg");
  const keys = ["salary", "other", "c80", "health", "hra", "homeInterest", "nps", "more", "employerNps"] as const;
  const n = Object.fromEntries(keys.map((k) => [k, f.n(k)])) as Record<(typeof keys)[number], number>;
  const ok = keys.every((k) => n[k] >= 0 && n[k] <= 1e11) && n.salary + n.other > 0;
  const r = ok ? regimes({ ...n, age: f.v.age as Age }) : null;
  const L = REGIME.old.limits;
  return (
    <Split left={<>
      {f.box("salary", "Salary a year, before any deduction (₹)", "Or pension from a former employer")}{f.box("other", "Interest, rent and other income (₹)", "Leave out gains on shares, funds and crypto")}
      <Field id="rg-age" label="Your age">{(a) => <Select {...a} value={f.v.age} onChange={(e) => f.set("age", e.target.value)}><option value="under60">Under 60</option><option value="60to79">60 to 79</option><option value="80up">80 or older</option></Select>}</Field>
      {f.box("employerNps", "NPS paid by your employer (₹)", "Only if it is part of the salary above. Counts in both")}
      <p className="border-t pt-4 font-semibold sm:col-span-2">Counted only in the old regime</p>
      {f.box("c80", "PF, PPF, ELSS, LIC, school fees (₹)", `Once 80C. Counted up to ${exampleInr(L.c80)}`)}{f.box("health", "Health insurance premiums (₹)", "Once 80D. Usually up to ₹25,000, or ₹50,000 for those over 60")}
      {f.box("hra", "Rent allowance that is exempt (₹)", "The exempt part of HRA, from your employer")}{f.box("homeInterest", "Home loan interest, home you live in (₹)", `Counted up to ${exampleInr(L.homeInterest)}`)}
      {f.box("nps", "Your own extra NPS (₹)", `Counted up to ${exampleInr(L.nps)}`)}{f.box("more", "Anything else (₹)", "Education loan interest, donations, savings interest")}
    </>} right={!r ? <p>Enter your salary or other income.</p> : <>
      <Big label={Math.abs(r.gap) < 1 ? "On these figures" : `On these figures, less tax in the ${r.gap > 0 ? "new" : "old"} regime`}>{Math.abs(r.gap) < 1 ? "No difference" : exampleInr(Math.abs(r.gap))}</Big>
      <div className="mt-5 relative overflow-x-auto" tabIndex={0} role="region" aria-label="Both regimes">
        <table className="w-full min-w-60"><thead><tr className="border-b text-sm text-muted-foreground"><th scope="col" className="py-1.5 text-left font-medium"><span className="sr-only">Line</span></th><th scope="col" className="py-1.5 text-right font-medium">Old</th><th scope="col" className="py-1.5 pl-4 text-right font-medium">New</th></tr></thead>
          <tbody>{([["Taken off", "taken"], ["Taxable income", "taxable"], ["Income tax", "tax"], ["Surcharge", "surcharge"], ["Cess, 4%", "cess"]] as const).filter(([, k]) => k !== "surcharge" || r.old.surcharge + r.new.surcharge > 0).map(([l, k]) => <tr key={k}><th scope="row" className="py-1.5 text-left font-normal">{l}</th><td className="py-1.5 text-right">{exampleInr(r.old[k])}</td><td className="py-1.5 pl-4 text-right">{exampleInr(r.new[k])}</td></tr>)}<tr className="border-t text-lg font-semibold"><th scope="row" className="py-2 text-left">Tax to pay</th><td className="py-2 text-right">{exampleInr(r.old.total)}</td><td className="py-2 pl-4 text-right">{exampleInr(r.new.total)}</td></tr></tbody></table>
      </div>
      <p className="mt-4">{r.new.total < 1 ? "The new regime already takes nothing, so the old one cannot do better." : r.needed === null ? "No amount of deductions makes the old regime cheaper here." : `The two are level when old-regime deductions reach ${exampleInr(r.needed)}. You have entered ${exampleInr(r.claimed)}, after the limits.`}</p>
      <p className="mt-3 text-sm text-muted-foreground">Rates for tax year {TAX_RULES.taxYear}, for a resident. Not counted: tax at special rates on share gains and crypto, and limits this page cannot check.</p>
    </>} />
  );
}

/* ---------- deposits ---------- */

type Money = (n: number) => string;
const SlabField = ({ id, value, onChange }: { id: string; value: string; onChange(v: string): void }) => <Field id={id} label="Your tax slab" hint="4% cess is added">{(a) => <Select {...a} value={value} onChange={(e) => onChange(e.target.value)}>{TAX_SLABS.map((s) => <option key={s} value={s}>{s}%</option>)}</Select>}</Field>;

export function LadderTool({ today, slab = 30, money = exampleInr }: { today: string; slab?: number; money?: Money }) {
  const f = useBoxes({ amount: "500000", rungs: "5", gap: "12", y1: String(typicalFdRate(1)), y3: String(typicalFdRate(3)), y5: String(typicalFdRate(5)), slab: String(slab) }, "ld");
  const [amount, rungs, gap, y1, y3, y5] = (["amount", "rungs", "gap", "y1", "y3", "y5"] as const).map(f.n);
  const ok = amount > 0 && amount <= 1e11 && [y1, y3, y5].every((x) => x > 0 && x <= 20);
  const r = ok ? ladder({ amount, rungs, gapMonths: gap, y1, y3, y5, slabPct: f.n("slab"), start: today }) : null;
  const every = gap === 12 ? "year" : `${gap} months`;
  return (
    <Split left={<>
      {f.box("amount", "Amount to put away (₹)")}
      <Field id="ld-n" label="Split into">{(a) => <Select {...a} value={f.v.rungs} onChange={(e) => f.set("rungs", e.target.value)}>{[2, 3, 4, 5, 6, 8, 10].map((x) => <option key={x} value={x}>{x} deposits</option>)}</Select>}</Field>
      <Field id="ld-g" label="One matures every">{(a) => <Select {...a} value={f.v.gap} onChange={(e) => f.set("gap", e.target.value)}><option value="3">3 months</option><option value="6">6 months</option><option value="12">year</option></Select>}</Field>
      <SlabField id="ld-slab" value={f.v.slab} onChange={(x) => f.set("slab", x)} />
      {f.box("y1", "Rate for 1 year (%)", `Middle of our list from ${formatDate(RATES.bankFd.asOf)}. Ask your bank`)}{f.box("y3", "Rate for 3 years (%)")}{f.box("y5", "Rate for 5 years (%)")}
    </>} right={!r ? <p>Check the amount and the rates.</p> : <>
      <Big label={`Comes free every ${every}`}>{money(r.each)}<span className="text-2xl"> plus interest</span></Big>
      <div className="mt-5 relative overflow-x-auto" tabIndex={0} role="region" aria-label="The ladder"><table className="w-full min-w-60"><thead><tr className="border-b text-left text-sm text-muted-foreground"><th scope="col" className="py-1.5 font-medium">Matures</th><th scope="col" className="py-1.5 text-right font-medium">Rate</th><th scope="col" className="py-1.5 text-right font-medium">You keep, after tax</th></tr></thead><tbody className="divide-y">{r.rows.map((x) => <tr key={x.on}><th scope="row" className="py-1.5 text-left font-normal">{formatDate(x.on)}</th><td className="py-1.5 text-right">{formatPct(x.rate, 2)}</td><td className="py-1.5 text-right font-medium">{money(x.kept)}</td></tr>)}</tbody></table></div>
      <Rows><Row k="Average rate of the ladder" v={formatPct(r.average, 2)} /><Row k={`One deposit until ${formatDate(r.one.on)}`} v={formatPct(r.one.rate, 2)} /></Rows>
      <p className="mt-4 text-sm">{r.average >= r.one.rate - 0.005 ? "On these rates, the ladder gives up nothing for being easier to reach." : `One long deposit pays ${(r.one.rate - r.average).toFixed(2)} points more, and none of it is free until the end without a penalty.`} When a deposit matures, it can go back in for the longest term, and the ladder keeps going.</p>
      {amount > TAX_RULES.dicgcLimitInr && <p className="mt-3 rounded-lg bg-amber-100 p-3 text-sm text-amber-950">Deposit insurance covers ₹5 lakh per person at each bank, interest included. All of this at one bank goes above that.</p>}
    </>} />
  );
}

export function BreakTool({ today, deposits = [], slab = 30, money = exampleInr }: { today: string; deposits?: readonly BankHolding[]; slab?: number; money?: Money }) {
  const own = (h: BankHolding) => ({ amount: String(Math.round(h.principal)), rate: String(h.ratePct), start: h.startDate, end: h.maturityDate! });
  const first = deposits[0];
  const f = useBoxes({ ...(first ? own(first) : { amount: "300000", rate: "6", start: addMonths(today, -12), end: addMonths(today, 36) }), held: first ? String(first.ratePct) : "6", penalty: "1", next: String(Math.round((typicalFdRate(3) + 0.5) * 100) / 100), slab: String(first?.taxSlabPct ?? slab), pick: first?.id ?? "" }, "bk");
  const [amount, rate, held, penalty, next] = (["amount", "rate", "held", "penalty", "next"] as const).map(f.n);
  const ok = amount > 0 && amount <= 1e11 && [rate, held, next].every((x) => x > 0 && x <= 20) && penalty >= 0 && penalty <= 5 && f.v.start !== "" && f.v.end !== "" && f.v.start < today && f.v.end > today;
  const r = ok ? breakFd({ amount, ratePct: rate, start: f.v.start, maturity: f.v.end, heldRatePct: held, penaltyPct: penalty, newRatePct: next, slabPct: f.n("slab") }, today) : null;
  const date = (k: "start" | "end", label: string) => <Field id={`bk-${k}`} label={label}>{(a) => <Input {...a} type="date" value={f.v[k]} onChange={(e) => f.set(k, e.target.value)} />}</Field>;
  return (
    <Split left={<>
      {deposits.length > 0 && <Field id="bk-pick" label="Your deposit" className="sm:col-span-2">{(a) => <Select {...a} value={f.v.pick} onChange={(e) => { const h = deposits.find((x) => x.id === e.target.value)!; f.many({ ...own(h), held: String(h.ratePct), pick: h.id, slab: String(h.taxSlabPct ?? slab) }); }}>{deposits.map((h) => <option key={h.id} value={h.id}>{h.bankName} {h.schemeType}, {h.ratePct}%, {formatDate(h.maturityDate!)}</option>)}</Select>}</Field>}
      {f.box("amount", "Amount you deposited (₹)")}{f.box("rate", "Its rate (% a year)")}
      {date("start", "Opened on")}{date("end", "Matures on")}
      {f.box("held", "Rate for the time it has run (%)", "What the bank paid on the opening day for a deposit this long. Ask for it")}{f.box("penalty", "Penalty (percentage points)", "Often 0.5 to 1")}
      {f.box("next", "Rate you would get now (%)", "For the time that is left")}
      <SlabField id="bk-slab" value={f.v.slab} onChange={(x) => f.set("slab", x)} />
    </>} right={!r ? <p>Check the figures. The deposit must have started, and must not have matured yet.</p> : <>
      <Big label={`By ${formatDate(f.v.end)}, breaking it leaves you`}>{Math.abs(r.gap) < 1 ? "The same" : <span className={r.gap < 0 ? "text-rose-700" : "text-emerald-700"}>{money(Math.abs(r.gap))} {r.gap < 0 ? "less" : "more"}</span>}</Big>
      <Rows>
        <Row k="If you stay, after tax" v={money(r.stayKept)} strong /><Row k="If you break and book again, after tax" v={money(r.moveKept)} strong />
        <Row k="Rate paid for the time so far" v={formatPct(r.paid, 2)} /><Row k="Lost on the day you break it" v={money(r.lost)} />
        {r.evenRate !== null && <Row k="New rate at which the two are level" v={formatPct(r.evenRate, 2)} />}
      </Rows>
      <p className="mt-4 text-sm">{r.gap > 0 && r.gap < amount * 0.005 ? "The difference is small for the trouble, and a mistake in one rate could turn it around. " : ""}A tax-saver deposit cannot be broken before 5 years. If you need only part of the money, ask about a loan or overdraft against the deposit too.</p>
    </>} />
  );
}

/* ---------- health policy ---------- */

const MARK: Record<Mark, { Icon: typeof Check; tone: string; word: string }> = { good: { Icon: Check, tone: "text-emerald-700", word: "Fine" }, watch: { Icon: CircleAlert, tone: "text-amber-800", word: "Know this" }, weak: { Icon: TriangleAlert, tone: "text-rose-700", word: "Weak spot" } };
export function HealthTool() {
  const [a, setA] = useState<Record<string, number>>({});
  const r = judge(a);
  const f = useBoxes({ limit: "5000", room: "8000", days: "4", linked: "200000", spared: "80000" }, "hr");
  const [limit, room, days, linked, spared] = (["limit", "room", "days", "linked", "spared"] as const).map(f.n);
  const ok = limit > 0 && room > 0 && days > 0 && days <= 365 && linked >= 0 && spared >= 0;
  const cut = ok ? roomCut({ limit, room, days, linked, spared }) : null;
  return (
    <>
      <p className="max-w-prose">Keep the policy document open. The answers are in it, not in the brochure. Skip what you cannot find.</p>
      <div className="mt-4 divide-y">
        {HEALTH.map((q, i) => { const mine = a[q.id] === undefined ? null : q.options[a[q.id]]; const M = mine ? MARK[mine.mark] : null; return (
          <fieldset key={q.id} className="py-5"><legend className="float-left w-full text-lg font-semibold">{i + 1}. {q.ask}</legend><p className="clear-both text-sm text-muted-foreground">{q.where}</p>
            <div className="mt-3 flex flex-wrap gap-2">{q.options.map((o, k) => <label key={o.text} className={cn("cursor-pointer rounded-full border px-4 py-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring", a[q.id] === k ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}><input type="radio" className="sr-only" name={`hq-${q.id}`} checked={a[q.id] === k} onChange={() => setA({ ...a, [q.id]: k })} />{o.text}</label>)}</div>
            <p aria-live="polite" className={cn("mt-3 sm:min-h-6", M?.tone)}>{mine && M && <><M.Icon aria-hidden className="mr-1.5 inline size-4 -translate-y-px" /><span className="font-semibold">{M.word}.</span> <span className="text-foreground">{mine.why}</span></>}</p>
          </fieldset>); })}
      </div>
      <div aria-live="polite" className="num rounded-xl bg-muted p-5">
        {r.done === 0 ? <p>Your weak spots will be listed here.</p> : <>
          <p className="text-2xl font-semibold">{r.weak.length ? `${r.weak.length} weak spot${r.weak.length === 1 ? "" : "s"}` : "No weak spot so far"}, from {r.done} of {HEALTH.length} answers</p>
          {r.weak.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5">{r.weak.map(({ q, o }) => <li key={q.id}>{q.ask} <span className="font-medium">{o.text}.</span></li>)}</ul>}
          <p className="mt-3 text-sm">Do not drop a policy because of this list. A new one can start its waiting periods again. At renewal you can ask to move to another insurer and keep the waiting time already served.</p></>}
      </div>
      <h2 className="mt-10 text-xl font-semibold">What a room rent limit really costs</h2>
      <p className="mb-5 mt-1 max-w-prose text-muted-foreground">Take a dearer room than the limit, and the surgeon&apos;s fee and other charges tied to the room are cut in the same proportion.</p>
      <Split left={<>{f.box("limit", "Policy's limit for a day (₹)")}{f.box("room", "Room you take, for a day (₹)")}{f.box("days", "Days in hospital")}{f.box("linked", "Doctor, surgery, theatre and nursing (₹)")}{f.box("spared", "Medicines, tests, implants and ICU (₹)", "By rule, these must not be cut")}</>} right={!cut ? <p>Check the figures.</p> : <>
        <Big label="You would pay">{exampleInr(cut.you)}</Big>
        <Rows><Row k="The whole bill" v={exampleInr(cut.bill)} /><Row k="The insurer pays" v={exampleInr(cut.paid)} /><Row k="Extra rent itself" v={exampleInr(cut.rentGap)} /><Row k="Cut from the other charges" v={exampleInr(cut.you - cut.rentGap)} strong /></Rows>
        <p className="mt-4 text-sm">Before any co-payment, items the policy does not cover, or the cover running out.</p></>} />
    </>
  );
}

/* ---------- lost money ---------- */

const PLACES: { name: string; what: string; need: string; href: string; site: string }[] = [
  { name: "Start here: all kinds in one place", what: "The Finance Ministry's page, opened in May 2026. It leads to the searches for deposits, insurance, shares and mutual funds.", need: "Full name. A PAN or date of birth narrows it", href: "https://www.unclaimedassetsportal.in", site: "unclaimedassetsportal.in" },
  { name: "Bank deposits", what: "RBI's UDGAM. Savings, current and fixed deposits not touched for 10 years, from about 30 banks.", need: "A mobile number to log in, the holder's name, and one of PAN, voter ID, passport, licence or date of birth", href: "https://udgam.rbi.org.in", site: "udgam.rbi.org.in" },
  { name: "Mutual funds", what: "SEBI's MITRA. Folios with no activity by the investor for 10 years.", need: "Name, with PAN, date of birth or an old address", href: "https://app.mfcentral.com/links/inactive-folios", site: "app.mfcentral.com" },
  { name: "Shares and dividends", what: "The Investor Education and Protection Fund. Companies send it what nobody claimed for 7 years.", need: "Name, and the company or folio if you have it", href: "https://www.iepf.gov.in", site: "iepf.gov.in" },
  { name: "Insurance and LIC", what: "IRDAI's Bima Bharosa. LIC and each insurer also have a search on their own site.", need: "Name and date of birth. The policy number or PAN helps", href: "https://bimabharosa.irdai.gov.in", site: "bimabharosa.irdai.gov.in" },
  { name: "Provident fund", what: "Old PF accounts from past jobs stay in your name.", need: "The UAN, or an old salary slip with the PF number", href: "https://www.epfindia.gov.in", site: "epfindia.gov.in" },
];
const CLUES = ["Old passbooks, FD receipts and cheque books", "Share certificates and dividend slips", "LIC bonds and premium receipts", "Salary slips from past jobs", "Post office passbooks. There is no online search, so ask at the branch", "Old bank statements, for small yearly payments to an insurer or a fund", "Letters to an address you have moved from"];
export function LostTool() {
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const tick = (id: string) => (e: { target: { checked: boolean } }) => { const n = new Set(done); if (e.target.checked) n.add(id); else n.delete(id); setDone(n); };
  return (
    <>
      <p className="flex items-start gap-3 rounded-xl bg-amber-100 p-4 text-amber-950"><TriangleAlert aria-hidden className="mt-1 size-5 shrink-0" /><span>Searching and claiming are free. Anyone who asks for a fee, an OTP or a share of the money is not from these offices. Check that the address in your browser is the one shown here.</span></p>
      <h2 className="mt-8 text-xl font-semibold">1. Look for clues at home</h2>
      <div className="mt-3 grid gap-x-10 gap-y-2.5 sm:grid-cols-2">{CLUES.map((c) => <Checkbox key={c} label={c} className="text-base" checked={done.has(c)} onChange={tick(c)} />)}</div>
      <h2 className="mt-8 text-xl font-semibold">2. Search the official places</h2>
      <p className="mt-1 text-muted-foreground">Try old spellings, a maiden name, and the name with initials. Do the same for parents and grandparents.</p>
      <ul className="mt-3 divide-y border-y">{PLACES.map((p) => <li key={p.name} className="grid gap-x-8 gap-y-2 py-4 md:grid-cols-[1.5fr_1fr]"><div><Checkbox label={p.name} className="text-base font-semibold" checked={done.has(p.name)} onChange={tick(p.name)} /><p className="ml-6 text-muted-foreground">{p.what}</p></div><div className="ml-6 md:ml-0"><p className="text-sm"><span className="text-muted-foreground">It asks for: </span>{p.need}</p><a href={p.href} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-1.5 break-all font-semibold underline underline-offset-4">{p.site}<ExternalLink aria-hidden className="size-4 shrink-0" /></a></div></li>)}</ul>
      <h2 className="mt-8 text-xl font-semibold">3. Claim it</h2>
      <ol className="mt-2 max-w-prose list-decimal space-y-1.5 pl-5"><li>Note the reference number the search gives.</li><li>Go to the bank, insurer, fund or company itself. The search sites only find the money. For shares, the claim is filed as Form IEPF-5.</li><li>Take identity and address proof. For someone who has died, also the death certificate, and proof that you are the nominee or heir.</li><li>Ask for a written acknowledgement with a date.</li></ol>
      <p className="num mt-6 font-medium" aria-live="polite">{done.size} of {CLUES.length + PLACES.length} looked at. Ticks are not saved.</p>
    </>
  );
}
