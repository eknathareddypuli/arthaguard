"use client";
import { CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { todayInIndia } from "@/lib/dates";
import { formatDate, formatInr } from "@/lib/format";
import { compareFunds, matchFund, mergeFunds, parseStatement, pdfLines, StatementError, toHolding, type Matched, type Statement } from "@/lib/statement";
import { OWNERS, type Holding, type Owner } from "@/lib/types";
import { holdingSchema } from "@/lib/validation";

const s = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
interface Props { data: ArrayBuffer; holdings: readonly Holding[]; onImport(h: Holding[], message: string): void }

export function StatementImport({ data, holdings, onImport }: Props) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<Statement | null>(null);
  const [match, setMatch] = useState<Record<number, Matched | null>>({});
  const [owner, setOwner] = useState<Owner>("Self");

  async function read(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const got = parseStatement(await pdfLines(data, password));
      setPassword(""); // not needed again, so it is dropped at once
      setSt(got);
      // Codes are looked up two at a time, to stay gentle on a free service.
      const queue = got.funds.map((f, i) => [i, f] as const);
      const worker = async () => { for (let next = queue.shift(); next; next = queue.shift()) { const [i, f] = next; const m = await matchFund(f, got.to ?? todayInIndia()).catch(() => null); setMatch((x) => ({ ...x, [i]: m })); } };
      void Promise.all([worker(), worker()]);
    } catch (x) { setError(x instanceof StatementError ? x.message : "This PDF could not be read."); }
    setBusy(false);
  }

  if (!st) return (
    <form onSubmit={read} className="mt-3 max-w-sm space-y-3">
      <Field id="st-p" label="Password for this file" hint="The one you chose when you asked for the statement. Leave it empty if there is none. It is used here once and not saved" error={error ?? undefined}>{(a) => <Input {...a} type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      <Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Open the statement</Button>
    </form>
  );

  const done = Object.keys(match).length;
  const waiting = done < st.funds.length;
  const to = st.to ?? todayInIndia();
  const against = waiting ? null : compareFunds(holdings, st.funds.map((f, i) => toHolding(f, match[i] ?? null, owner, to, String(i))));
  const known = against ? against.rows.filter((r) => r.state !== "new") : [];
  const off = known.filter((r) => r.state === "different");
  const go = () => {
    const made = st.funds.map((f, i) => toHolding(f, match[i] ?? null, owner, to, crypto.randomUUID()));
    const valid = made.filter((h) => holdingSchema.safeParse(h).success);
    const m = mergeFunds(holdings.filter((h) => !h.id.startsWith("s-")), valid);
    const lost = made.length - valid.length;
    onImport(m.holdings, `${[m.added && `${s(m.added, "fund")} added`, m.updated && `${m.updated} updated`, lost && `${lost} could not be used`].filter(Boolean).join(", ")}.`);
  };
  return (
    <>
      <p className="mt-1">{s(st.funds.length, "fund")} found{st.to ? `, up to ${formatDate(st.to)}` : ""}{st.closed ? `. ${s(st.closed, "fund")} you have fully sold ${st.closed === 1 ? "is" : "are"} left out` : ""}.</p>
      {st.failed.length > 0 && <div className="mt-3 rounded-lg bg-rose-100 p-3 text-sm text-rose-900"><p className="font-semibold">Not imported, because the rows did not add up to the closing balance. Add {st.failed.length === 1 ? "it" : "these"} by hand:</p><ul className="mt-1 list-disc pl-5">{st.failed.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
      {st.funds.length > 0 && (
        <>
          <ul className="mt-3 max-h-72 divide-y overflow-y-auto rounded-md border" tabIndex={0} aria-label="Funds found">
            {st.funds.map((f, i) => (
              <li key={i} className="num px-3 py-2.5 text-sm">
                <p className="break-words font-medium">{f.name}</p>
                <p className="text-muted-foreground">{s(f.lots.length, "purchase")}, {f.units.toLocaleString("en-IN")} units, {formatInr(f.cost)} paid in{f.value !== null ? `, worth ${formatInr(f.value)}` : ""}</p>
                {f.notes.map((n) => <p key={n} className="mt-1 flex gap-1.5 text-amber-800"><TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{n}</p>)}
                {!(i in match) ? <p className="mt-1 flex items-center gap-1.5 text-muted-foreground"><LoaderCircle aria-hidden className="size-4 animate-spin" />Finding its daily NAV</p>
                  : match[i] ? <p className="mt-1 flex items-center gap-1.5 text-emerald-700"><CircleCheck aria-hidden className="size-4" />Will follow the daily NAV</p>
                    : <p className="mt-1 flex items-center gap-1.5 text-amber-800"><TriangleAlert aria-hidden className="size-4 shrink-0" />No daily NAV found. It keeps the statement&apos;s value until you edit it.</p>}
              </li>
            ))}
          </ul>
          <Field id="st-o" label="Whose funds are these?" className="mt-4 max-w-60">{(a) => <Select {...a} value={owner} onChange={(e) => setOwner(e.target.value as Owner)}>{OWNERS.map((o) => <option key={o} value={o}>{o === "Self" ? "Mine" : o}</option>)}</Select>}</Field>
          {against && (known.length > 0 || against.missing.length > 0) && (
            <section aria-label="Statement Match" className="num mt-4 rounded-md border p-3">
              <p className="font-semibold">Statement Match</p>
              <p className="mt-0.5 text-sm">{known.length - off.length} of {known.length} funds you listed agree with the statement.</p>
              {off.length > 0 && <ul className="mt-2 divide-y text-sm">{off.map((r) => <li key={r.id} className="py-2"><p className="break-words font-medium">{r.name}</p>{r.units && <p>Units: you have {r.units[0]?.toLocaleString("en-IN", { maximumFractionDigits: 3 })}, the statement says <span className="font-semibold">{r.units[1].toLocaleString("en-IN", { maximumFractionDigits: 3 })}</span></p>}{r.paid && <p>Paid in: you have {formatInr(r.paid[0])}, the statement says <span className="font-semibold">{formatInr(r.paid[1])}</span></p>}{r.units && r.units[0] !== null && r.units[0] > r.units[1] && <p className="text-amber-800">Fewer units now. If you sold some, note the sale in What I Sold first.</p>}</li>)}</ul>}
              {against.missing.length > 0 && <div className="mt-2 border-t pt-2 text-sm"><p>Listed here, but not in the statement. They stay as they are:</p><ul className="mt-1 list-disc pl-5">{against.missing.map((n, i) => <li key={i} className="break-words">{n}</li>)}</ul></div>}
              <p className="mt-2 text-sm text-muted-foreground">To change nothing, just close this window.</p>
            </section>
          )}
          <Button className="mt-4" onClick={go} disabled={waiting}>{waiting ? `Checking ${done} of ${st.funds.length}` : off.length || known.length ? "Take the statement's figures" : `Add ${st.funds.length === 1 ? "this fund" : "these funds"}`}</Button>
          <p className="mt-2 text-sm text-muted-foreground">Funds you already listed take the statement&apos;s figures. Compare one or two totals with the PDF.</p>
        </>
      )}
    </>
  );
}
