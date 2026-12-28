"use client";
import { ArrowLeft, Download, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { interestInYear, taxYearName, taxYearOf } from "@/lib/advanceTax";
import { download } from "@/lib/backup";
import { formatDate, formatInr, formatPct } from "@/lib/format";
import { ownerOf } from "@/lib/mathEngine";
import { loanInterestInYear } from "@/lib/money";
import { openGains } from "@/lib/rhythm";
import { CLASS_NAMES, countOf, cryptoCsv, gainOf, gainsCsv, gainsReport, saleClass, saleKindOf, sellFrom, type GainsReport, type SaleClass } from "@/lib/sales";
import { DISCLAIMER, TAX_RULES } from "@/lib/taxRules";
import { OWNERS, SALE_KINDS, type BankHolding, type Owner, type Portfolio, type PortfolioAnalysis, type Sale } from "@/lib/types";
import { saleSchema } from "@/lib/validation";
import { DataTable } from "./DataTable";
import { num, show, useFigures } from "./figures";
import { Signed } from "./Month";

const SHORT: Record<SaleClass, string> = { equityShort: "20%, within a year", equityLong: "12.5%, held longer", slab: "Your slab", otherLong: "12.5%, held long", crypto: "30%, crypto" };
const who = (o: Owner) => (o === "Self" ? "Mine" : o);
const round = (n: number) => Number(n.toFixed(4));

interface FormProps { portfolio: Portfolio; analysis: PortfolioAnalysis; today: string; start?: string; edit?: Sale; onSave(p: Partial<Portfolio>, message: string): void; onClose(): void }
export function SaleForm({ portfolio, analysis, today, start, edit, onSave, onClose }: FormProps) {
  const list = portfolio.holdings.flatMap((h) => { const v = analysis.holdings.find((x) => x.id === h.id); return v && saleKindOf(h) ? [{ h, v }] : []; });
  const [id, setId] = useState(edit ? "" : start ?? list[0]?.h.id ?? "");
  const picked = list.find((x) => x.h.id === id);
  const all = (x: typeof picked) => (x ? String(countOf(x.h) ? round(countOf(x.h)!.n) : 100) : "");
  const [v, setV] = useState({
    count: all(picked), on: edit?.on ?? today, proceeds: edit ? String(edit.proceeds) : "", tds: show(edit?.tds),
    kind: edit?.kind ?? (SALE_KINDS[0] as string), name: edit?.name ?? "", boughtOn: edit?.boughtOn ?? "", cost: edit ? String(edit.cost) : "", owner: edit?.owner ?? ("Self" as string),
  });
  const [takeOff, setTakeOff] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const put = (k: keyof typeof v, x: string) => { setErrors(({ [k]: _, ...rest }) => rest); setV({ ...v, [k]: x }); };
  const box = (k: keyof typeof v, label: string, hint?: string, type?: string) => <Field id={`sf-${k}`} label={label} hint={hint} error={errors[k]}>{(a) => <Input {...a} type={type ?? "text"} max={type ? today : undefined} inputMode={type || k === "name" ? undefined : "decimal"} autoComplete="off" value={v[k]} onChange={(e) => put(k, e.target.value)} />}</Field>;
  const count = picked ? countOf(picked.h) : null;
  const have = count?.n ?? 100;
  // A figure within a rounding step of everything counts as everything.
  const share = Math.abs(num(v.count) - have) < 0.0001 ? 1 : num(v.count) / have;
  const isCrypto = (picked ? saleKindOf(picked.h) : v.kind) === "Crypto";
  const tds = isCrypto && v.tds.trim() ? num(v.tds) : 0;
  const made = picked && share > 0 && share <= 1 && num(v.proceeds) >= 0 && v.on && v.on <= today ? sellFrom(picked.h, picked.v, { on: v.on, share, proceeds: num(v.proceeds), tds }, today, () => crypto.randomUUID()) : null;
  const typed = picked ? null : saleSchema.safeParse({ ...(edit?.lots ? { lots: edit.lots } : {}), ...(edit?.tookOff ? { tookOff: edit.tookOff } : {}), id: edit?.id ?? "new", kind: v.kind, name: v.name, on: v.on, boughtOn: v.boughtOn, cost: num(v.cost), proceeds: num(v.proceeds), ...(tds > 0 ? { tds } : {}), ...(v.owner === "Self" ? {} : { owner: v.owner }) });
  const lines = made?.sales ?? (typed?.success ? [typed.data] : []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const bad: Record<string, string> = {};
    if (!v.on || v.on > today) bad.on = "Choose a date up to today";
    if (!(num(v.proceeds) >= 0)) bad.proceeds = "Enter what you received";
    if (!(tds >= 0)) bad.tds = "Enter an amount";
    if (picked) { if (!(share > 0 && share <= 1)) bad.count = `Enter a number up to ${round(have)}`; else if (made?.short) bad.count = "You had not bought that many by this date"; }
    else if (typed && !typed.success) for (const i of typed.error.issues) bad[String(i.path[0])] ??= i.message;
    if (Object.keys(bad).length) { setErrors(bad); requestAnimationFrame(() => document.getElementById(`sf-${Object.keys(bad)[0]}`)?.focus()); return; }
    const sales = portfolio.sales ?? [];
    if (edit && typed?.success) onSave({ sales: sales.map((s) => (s.id === edit.id ? typed.data : s)) }, "Sale updated.");
    else if (picked && made) {
      const added = takeOff ? made.sales : made.sales.map(({ tookOff: _, ...s }) => s);
      onSave({ sales: [...sales, ...added], ...(takeOff ? { holdings: portfolio.holdings.flatMap((h) => (h.id === picked.h.id ? (made.rest ? [made.rest] : []) : [h])) } : {}) }, takeOff ? "Sale saved, and taken off your holdings." : "Sale saved.");
    } else if (typed?.success) onSave({ sales: [...sales, { ...typed.data, id: crypto.randomUUID() }] }, "Sale saved.");
    onClose();
  };
  const plan = picked?.h.bucket === "mutualFund" && picked.h.sip && takeOff && share < 1;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={edit ? "Edit this sale" : "What did you sell?"} description="Saved only in this browser. Leave out PAN, phone and account numbers.">
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {!edit && <Field id="sf-id" label="Holding" className="sm:col-span-2">{(a) => <Select {...a} value={id} onChange={(e) => { setId(e.target.value); setErrors({}); setV({ ...v, count: all(list.find((x) => x.h.id === e.target.value)) }); }}>{list.map(({ h, v: x }) => <option key={h.id} value={h.id}>{x.label}{ownerOf(h) === "Self" ? "" : ` (${h.owner})`}</option>)}<option value="">Something not listed here</option></Select>}</Field>}
        {picked ? box("count", count ? `How many ${count.word} did you sell?` : "How much of it did you sell (%)", count ? `You have ${have.toLocaleString("en-IN", { maximumFractionDigits: 4 })}` : "100 for all of it") : <>
          <Field id="sf-kind" label="Kind">{(a) => <Select {...a} value={v.kind} onChange={(e) => put("kind", e.target.value)}>{SALE_KINDS.map((k) => <option key={k}>{k}</option>)}</Select>}</Field>
          {box("name", "Name", "Such as the fund or company")}
          {box("boughtOn", "Bought on", v.kind === "Shares or equity fund" && v.boughtOn && v.boughtOn < "2018-02-01" ? "Bought before February 2018, so the cost can be the higher price of 31 January 2018. Ask your CA" : undefined, "date")}
          {box("cost", "What you paid (₹)", "Brokerage included")}
        </>}
        {box("on", "Sold on", undefined, "date")}
        {box("proceeds", "Received (₹)", "After brokerage. STT is not taken off")}
        {isCrypto && box("tds", "TDS the exchange cut (₹)", "Usually 1% of the sale")}
        {!picked && <Field id="sf-owner" label="Whose was it?">{(a) => <Select {...a} value={v.owner} onChange={(e) => put("owner", e.target.value)}>{OWNERS.map((o) => <option key={o} value={o}>{who(o)}</option>)}</Select>}</Field>}
        {picked && <Checkbox className="sm:col-span-2" label="Take it off my holdings too" checked={takeOff} onChange={(e) => setTakeOff(e.target.checked)} />}
        <div aria-live="polite" className="num sm:col-span-2">
          {lines.length > 0 && v.proceeds.trim() !== "" && <dl className="divide-y rounded-xl bg-muted px-4 py-1">{lines.map((s) => <div key={s.id} className="py-2.5"><dt className="flex justify-between gap-4 font-semibold"><span>{gainOf(s) < 0 ? "Loss" : "Gain"}</span><Signed n={gainOf(s)} /></dt><dd className="text-sm text-muted-foreground">Taxed at {SHORT[saleClass(s)].replace(/^Your/, "your")}. Cost {formatInr(s.cost)}{s.lots ? `, ${s.lots} purchases from ${formatDate(s.boughtOn)}` : `, bought ${formatDate(s.boughtOn)}`}</dd></div>)}</dl>}
          {picked?.h.bucket === "mutualFund" && lines.length > 0 && <p className="mt-2 text-sm text-muted-foreground">The oldest units are counted as sold first, as the tax rules ask.</p>}
          {plan && <p className="mt-2 text-sm text-amber-800">The SIP becomes a list of the purchases left. Its later instalments are not counted by themselves, so import a statement or add them.</p>}
        </div>
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Save</Button></div>
      </form>
    </Dialog>
  );
}

const person = (p: Portfolio, o: Owner) => (o === "Self" ? p.settings.taxSlabPct : (p.settings.slabs?.[o] ?? p.settings.taxSlabPct));
/** The report for one person and year, with old losses for the visitor alone. */
export function reportFor(p: Portfolio, year: number, owner: Owner = "Self"): GainsReport {
  const old = owner === "Self" && p.oldLosses?.year === year ? p.oldLosses : null;
  return gainsReport(p.sales, { year, owner, slabPct: person(p, owner), oldShort: old?.short, oldLong: old?.long });
}

/** Crypto stands apart, because its losses count for nothing. */
export function GainWords({ r }: { r: GainsReport }) {
  const rest = r.rows.filter((x) => x.cls !== "crypto");
  const net = rest.reduce((s, x) => s + x.gain, 0);
  const coins = r.rows.length > rest.length;
  return <>{rest.length > 0 && <><Signed n={net} /> on shares, funds and gold</>}{rest.length > 0 && coins && ", and "}{coins && <>{formatInr(r.crypto.gains)} of gains on crypto</>}.</>;
}
/** Tax still owed on sales made by a day, after TDS on them. An instalment does not cover a gain that came later. */
export const owedBy = (p: Portfolio, year: number) => (day: string) => { const r = reportFor({ ...p, sales: (p.sales ?? []).filter((s) => s.on <= day) }, year); return r.tax - r.crypto.tds; };

interface Props { portfolio: Portfolio; analysis: PortfolioAnalysis; today: string; onPatch(p: Partial<Portfolio>, message?: string): void }
export function Sold({ portfolio, analysis, today, onPatch }: Props) {
  const now = taxYearOf(today);
  const sales = portfolio.sales ?? [];
  const years = [...new Set([now, ...sales.map((s) => taxYearOf(s.on))])].sort((a, b) => b - a);
  const people = OWNERS.filter((o) => o === "Self" || sales.some((s) => ownerOf(s) === o));
  const [year, setYear] = useState(now);
  const [owner, setOwner] = useState<Owner>("Self");
  const [form, setForm] = useState<{ edit?: Sale } | null>(null);
  const [pack, setPack] = useState(false);
  const me = people.includes(owner) ? owner : "Self";
  const r = reportFor(portfolio, year, me);
  const coins = r.rows.filter((x) => x.cls === "crypto");
  const rest = r.rows.filter((x) => x.cls !== "crypto");
  const save = (name: string, text: string) => download(name, [text], "text/csv;charset=utf-8");
  return (
    <div className="space-y-6">
      <a href="#tools" className="inline-flex items-center gap-1.5 font-medium underline decoration-slate-400 underline-offset-4"><ArrowLeft aria-hidden className="size-4" />Tools</a>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="wide text-3xl sm:text-4xl">What I sold</h2><p className="mt-2 max-w-prose text-muted-foreground">Note each sale once. The gains report, the crypto sheet, the tax planner and the pack for your CA fill themselves.</p></div>
        <div className="flex flex-wrap items-end gap-3">
          <Field id="so-y" label="Tax year">{(a) => <Select {...a} className="w-32" value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>{taxYearName(y)}</option>)}</Select>}</Field>
          {people.length > 1 && <Field id="so-o" label="Whose">{(a) => <Select {...a} className="w-32" value={me} onChange={(e) => setOwner(e.target.value as Owner)}>{people.map((o) => <option key={o} value={o}>{who(o)}</option>)}</Select>}</Field>}
          <Button onClick={() => setForm({})}><Plus />Add a sale</Button>
          <Button variant="outline" onClick={() => setPack(true)}><Printer />CA Pack</Button>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <TaxOnSales r={r} />
        <Room r={r} portfolio={portfolio} analysis={analysis} today={today} current={year === now} owner={me} />
      </div>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>Capital Gains Report</CardTitle><CardDescription>Shares, funds and gold sold from April {year} to March {year + 1}.</CardDescription></div>{rest.length > 0 && <Button variant="outline" size="sm" onClick={() => save(`gains-${taxYearName(year)}.csv`, gainsCsv(r))}><Download />CSV</Button>}</div>
        {rest.length === 0 ? <p className="mt-4 text-muted-foreground">Nothing noted for this year. A switch from one fund to another is also a sale.</p> : (
          <div className="mt-4"><DataTable label="Sales" minWidth="50rem" rows={rest} rowKey={(x) => x.id} columns={[
            { label: "Sold", cell: (x) => <>{x.name}<span className="num block font-normal text-muted-foreground">{x.lots ? `${x.lots} purchases from ` : ""}{formatDate(x.boughtOn)}</span></> },
            { label: "On", cell: (x) => <span className="num whitespace-nowrap">{formatDate(x.on)}</span> },
            { label: "Cost", right: true, cell: (x) => formatInr(x.cost) },
            { label: "Received", right: true, cell: (x) => formatInr(x.proceeds) },
            { label: "Gain or loss", right: true, cell: (x) => <Signed n={x.gain} /> },
            { label: "Taxed at", cell: (x) => SHORT[x.cls] },
            { label: "Change", cell: (x) => <Edit s={x} onEdit={() => setForm({ edit: x })} onRemove={() => onPatch({ sales: sales.filter((s) => s.id !== x.id) }, `Removed the sale of ${x.name}. Holdings are not put back.`)} /> },
          ]} /></div>
        )}
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-[1.9fr_1fr]">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>Crypto Tax Sheet</CardTitle><CardDescription>One line a sale, in the columns of Schedule VDA in the tax return.</CardDescription></div>{coins.length > 0 && <Button variant="outline" size="sm" onClick={() => save(`crypto-${taxYearName(year)}.csv`, cryptoCsv(r))}><Download />CSV</Button>}</div>
          {coins.length === 0 ? <p className="mt-4 text-muted-foreground">No crypto sales noted for this year. Swapping one token for another also counts as a sale.</p> : <>
            <div className="mt-4"><DataTable label="Crypto sales" minWidth="46rem" rows={coins} rowKey={(x) => x.id} columns={[
              { label: "Token", cell: (x) => x.name },
              { label: "Acquired", cell: (x) => <span className="num whitespace-nowrap">{formatDate(x.boughtOn)}</span> },
              { label: "Sold", cell: (x) => <span className="num whitespace-nowrap">{formatDate(x.on)}</span> },
              { label: "Cost", right: true, cell: (x) => formatInr(x.cost) },
              { label: "Received", right: true, cell: (x) => formatInr(x.proceeds) },
              { label: "Income", right: true, cell: (x) => (x.gain < 0 ? "Nil" : formatInr(x.gain)) },
              { label: "Change", cell: (x) => <Edit s={x} onEdit={() => setForm({ edit: x })} onRemove={() => onPatch({ sales: sales.filter((s) => s.id !== x.id) }, `Removed the sale of ${x.name}. Holdings are not put back.`)} /> },
            ]} /></div>
            <dl className="num mt-4 grid max-w-md grid-cols-[1fr_auto] gap-x-4 gap-y-1.5"><dt>Income to report</dt><dd className="text-right font-semibold">{formatInr(r.crypto.gains)}</dd><dt>TDS cut, to claim back</dt><dd className="text-right font-semibold">{formatInr(r.crypto.tds)}</dd>{r.crypto.losses > 0 && <><dt>Losses, which do not count</dt><dd className="text-right">{formatInr(r.crypto.losses)}</dd></>}</dl>
            {coins.some((x) => x.cost > 0) && <p className="mt-3 text-sm text-muted-foreground">If you bought a token several times, the site knows one average price and date. Your exchange&apos;s own report has each purchase.</p>}
          </>}
        </Card>
        {me === "Self" ? <Losses key={year} r={r} year={year} portfolio={portfolio} onPatch={onPatch} /> : <Card><CardTitle>Losses to carry forward</CardTitle><Carry r={r} year={year} /></Card>}
      </div>

      {form && <SaleForm portfolio={portfolio} analysis={analysis} today={today} edit={form.edit} onSave={onPatch} onClose={() => setForm(null)} />}
      {pack && <CaPack portfolio={portfolio} r={r} owner={me} today={today} onDone={() => setPack(false)} />}
    </div>
  );
}
const Edit = ({ s, onEdit, onRemove }: { s: Sale; onEdit(): void; onRemove(): void }) => <span className="-my-1.5 flex"><Button variant="ghost" size="icon" aria-label={`Edit the sale of ${s.name}`} onClick={onEdit}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Remove the sale of ${s.name}`} onClick={onRemove}><Trash2 /></Button></span>;

function TaxOnSales({ r }: { r: GainsReport }) {
  const parts = r.parts.filter((p) => p.tax > 0.5);
  return (
    <Card>
      <CardTitle>Tax on these sales</CardTitle>
      <p className="num mt-3 text-4xl font-semibold leading-none">{formatInr(r.tax)}</p>
      <p className="num mt-2 text-muted-foreground">{r.rows.length ? <GainWords r={r} /> : "No sales noted yet."}</p>
      {parts.length > 0 && <dl className="num mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">{parts.map((p) => [<dt key={`${p.label}t`}>{p.label}</dt>, <dd key={`${p.label}d`} className="text-right font-medium">{formatInr(p.tax)}</dd>])}{r.crypto.tds > 0 && <><dt>TDS already cut on crypto</dt><dd className="text-right">-{formatInr(r.crypto.tds)}</dd></>}</dl>}
      <p className="mt-4 text-sm text-muted-foreground">With 4% cess, after losses are set off. Surcharge is not included. The rebate for incomes up to ₹12 lakh does not cover these special rates. <a href="#plan/tax" className="font-medium text-foreground underline underline-offset-4">Open the tax planner</a></p>
    </Card>
  );
}

function Room({ r, portfolio, analysis, today, current, owner }: { r: GainsReport; portfolio: Portfolio; analysis: PortfolioAnalysis; today: string; current: boolean; owner: Owner }) {
  const all = TAX_RULES.equity.annualExemptionInr;
  const open = owner === "Self" && current ? openGains(portfolio, analysis, today).long : 0;
  return (
    <Card>
      <CardTitle>Tax-Free Room</CardTitle>
      <CardDescription>Gains on shares and equity funds held over a year are tax-free up to {formatInr(all)} a year, for each person.</CardDescription>
      <p className="num mt-4 text-4xl font-semibold leading-none">{formatInr(r.exemptLeft)} <span className="text-lg font-normal text-muted-foreground">{current ? "left" : "was not used"}</span></p>
      <div aria-hidden className="mt-4 h-3 overflow-hidden rounded-full bg-muted"><div className="h-full bg-emerald-600" style={{ width: `${(r.exemptUsed / all) * 100}%` }} /></div>
      <p className="num mt-2 text-sm">{formatInr(r.exemptUsed)} used by sales in {taxYearName(r.year)}.</p>
      {open > 0 && <p className="num mt-3">What you still hold has {formatInr(open)} of such gains, not yet taken.</p>}
      <p className="mt-3 text-sm text-muted-foreground">{current ? `Unused room ends on 31 March ${r.year + 1} and does not carry over. ` : ""}This is a figure to know, not a reason to act. Selling also has costs, and a fund may charge an exit load.</p>
    </Card>
  );
}

const Carry = ({ r, year }: { r: GainsReport; year: number }) => (
  <>
    <dl className="num mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5"><dt>Short-term, to {taxYearName(year + 1)}</dt><dd className="text-right font-semibold">{formatInr(r.carryShort)}</dd><dt>Long-term, to {taxYearName(year + 1)}</dt><dd className="text-right font-semibold">{formatInr(r.carryLong)}</dd></dl>
    <p className="mt-3 text-sm text-muted-foreground">A loss carries forward for up to 8 years, but only if the return for its year is filed on time. A long-term loss can be set off only against long-term gains.</p>
  </>
);
function Losses({ r, year, portfolio, onPatch }: { r: GainsReport; year: number; portfolio: Portfolio; onPatch: Props["onPatch"] }) {
  const o = portfolio.oldLosses?.year === year ? portfolio.oldLosses : null;
  const f = useFigures({ short: show(o?.short), long: show(o?.long) }, {}, (n) => onPatch({ oldLosses: { year, ...n } }));
  return (
    <Card>
      <CardTitle>Losses, in and out</CardTitle>
      <CardDescription>From last year&apos;s return, under losses carried forward.</CardDescription>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{f.box("short", "Short-term, brought in (₹)")}{f.box("long", "Long-term, brought in (₹)")}</div>
      <Carry r={r} year={year} />
    </Card>
  );
}

/** Everything a CA asks for, on paper. Name and PAN are left blank for handwriting. */
export function CaPack({ portfolio, r, owner, today, onDone }: { portfolio: Portfolio; r: GainsReport; owner: Owner; today: string; onDone(): void }) {
  useEffect(() => {
    const title = document.title;
    document.title = `CA pack ${taxYearName(r.year)}`;
    const finish = () => { document.title = title; onDone(); };
    window.addEventListener("afterprint", finish, { once: true });
    const open = setTimeout(() => window.print(), 60);
    return () => { clearTimeout(open); window.removeEventListener("afterprint", finish); document.title = title; };
    // Opens once, for the moment the button was pressed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const mine = owner === "Self";
  const own = <T extends { owner?: Owner }>(xs: readonly T[] | undefined) => (xs ?? []).filter((x) => ownerOf(x) === owner);
  const interest = own(portfolio.holdings).filter((h): h is BankHolding => h.bucket === "bank").map((h) => ({ name: `${h.bankName} ${h.schemeType}`, amount: interestInYear(h, r.year) })).filter((x) => x.amount > 0);
  const loans = own(portfolio.loans).filter((l) => l.kind === "Home loan" || l.kind === "Education loan").map((l) => ({ name: `${l.name} (${l.kind})`, amount: loanInterestInYear(l, r.year) })).filter((x) => x.amount > 0);
  const t = mine && portfolio.advanceTax?.year === r.year ? portfolio.advanceTax : null;
  const cell = { padding: "4px 7px", borderBottom: "1px solid #dde3eb", verticalAlign: "top" as const, textAlign: "left" as const };
  const right = { ...cell, textAlign: "right" as const, whiteSpace: "nowrap" as const };
  const h2 = { fontSize: 15, fontWeight: 700, margin: "20px 0 6px", breakAfter: "avoid" as const };
  const table = (head: string[], rows: (string | number)[][], from: number) => <table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr>{head.map((h, i) => <th key={h} style={i >= from ? right : cell}>{h}</th>)}</tr></thead><tbody>{rows.map((x, k) => <tr key={k} style={{ breakInside: "avoid" }}>{x.map((c, i) => <td key={i} style={i >= from ? right : cell}>{typeof c === "number" ? formatInr(c) : c}</td>)}</tr>)}</tbody></table>;
  const none = <p>None noted.</p>;
  const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);
  const gains = r.rows.filter((x) => x.cls !== "crypto");
  const coins = r.rows.filter((x) => x.cls === "crypto");
  const kinds = (["equityShort", "equityLong", "slab", "otherLong", "crypto"] as const).filter((c) => r.rows.some((x) => x.cls === c));
  return createPortal(
    <article className="report num" style={{ color: "#0f172a", fontSize: 11, lineHeight: 1.45 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "end", borderBottom: "2px dashed #e08a00", paddingBottom: 10 }}>
        <div><h1 style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>CA pack</h1><p style={{ marginTop: 4 }}>Tax year {taxYearName(r.year)}, 1 April {r.year} to 31 March {r.year + 1}</p></div><p>{formatDate(today)}</p>
      </header>
      <p style={{ marginTop: 14 }}>Name: ______________________________ &nbsp; PAN: ____________________ &nbsp; (write by hand)</p>
      {today <= `${r.year + 1}-03-31` && <p style={{ marginTop: 8, fontWeight: 600 }}>The year is not over. Interest is for the whole year, if no deposit is closed early.</p>}
      <h2 style={h2}>1. Capital gains, sale by sale</h2>
      {gains.length ? table(["Sold", "Bought", "Sold on", "Kind", "Cost", "Received", "Gain"], gains.map((x) => [x.name, `${formatDate(x.boughtOn)}${x.lots ? `, first of ${x.lots}` : ""}`, formatDate(x.on), x.kind, x.cost, x.proceeds, x.gain]), 4) : none}
      {kinds.length > 0 && <><h2 style={h2}>2. Net gains by the periods in the return</h2>{table(["Kind", ...r.periods.map((p) => `To ${formatDate(p.to).replace(/ \d{4}$/, "")}`), "Year"], kinds.map((c) => [CLASS_NAMES[c], ...r.periods.map((p) => p.net[c]), r.periods.reduce((s, p) => s + p.net[c], 0)]), 1)}<p style={{ marginTop: 4, color: "#526079" }}>Before losses move between kinds. Crypto shows gains only.</p></>}
      <h2 style={h2}>3. Crypto, for Schedule VDA</h2>
      {coins.length ? <>{table(["Token", "Acquired", "Transferred", "Cost", "Consideration", "Income", "TDS"], coins.map((x) => [x.name, formatDate(x.boughtOn), formatDate(x.on), x.cost, x.proceeds, Math.max(0, x.gain), x.tds ?? 0]), 3)}</> : none}
      <h2 style={h2}>4. Interest on deposits</h2>
      {interest.length ? table(["From", "Interest"], [...interest.map((x) => [x.name, x.amount]), ["Total", sum(interest)]], 1) : none}
      <h2 style={h2}>5. Other figures</h2>
      {table(["Item", "Amount"], [
        ...(t ? [["Dividends", t.dividends ?? 0], ["Other income", t.other], ["TDS typed in the planner", t.tds], ["Advance tax paid", t.paid]] : []),
        ["TDS on crypto", r.crypto.tds], ...loans.map((l) => [`Interest on ${l.name}, estimated`, l.amount]),
        ...(mine && portfolio.oldLosses?.year === r.year ? [["Short-term loss brought in", portfolio.oldLosses.short], ["Long-term loss brought in", portfolio.oldLosses.long]] : []),
        ["Short-term loss to carry forward", r.carryShort], ["Long-term loss to carry forward", r.carryLong],
      ], 1)}
      <h2 style={h2}>6. To attach</h2>
      <p>Form 130 (once 16) from the employer, Form 168 (once 26AS), the Annual Information Statement, the broker&apos;s tax report, the CAMS and KFintech capital gains statement, exchange reports, interest certificates and the home loan certificate.</p>
      <p style={{ marginTop: 14, borderTop: "1px solid #dde3eb", paddingTop: 8, color: "#526079" }}>Figures are the visitor&apos;s own entries and ArthaGuard&apos;s working from them, at a {formatPct(person(portfolio, owner), 0)} slab. The certificates are what counts. Made at arthaguard.eknathalabs.com. {DISCLAIMER}</p>
    </article>,
    document.body,
  );
}
