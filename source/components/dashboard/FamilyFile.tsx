"use client";
import { Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Checkbox, Input } from "@/components/ui/field";
import { formatDate, formatInr } from "@/lib/format";
import { loanBalance } from "@/lib/money";
import type { Portfolio, PortfolioAnalysis } from "@/lib/types";
import { label } from "@/lib/validation";
import { bucketName } from "./shared";

interface Props { portfolio: Portfolio; analysis: PortfolioAnalysis; today: string; onSave(w: Record<string, string>): void }
interface Line { id: string; group: string; name: string; more: string; value: number }

/** What exists and where, for the people who may one day need it. Numbers and PINs are left for handwriting. */
export function FamilyFile({ portfolio, analysis, today, onSave }: Props) {
  const [where, setWhere] = useState(portfolio.where ?? {});
  const [amounts, setAmounts] = useState(false);
  const [printing, setPrinting] = useState(false);
  const lines: Line[] = [
    ...portfolio.holdings.flatMap((h) => { const v = analysis.holdings.find((x) => x.id === h.id); return v ? [{ id: h.id, group: bucketName(h.bucket), name: v.label, more: [v.subType, h.owner && h.owner !== "Self" ? h.owner : null, h.bucket === "bank" && h.maturityDate ? `matures ${formatDate(h.maturityDate)}` : null, h.bucket === "insurance" ? `matures ${formatDate(h.maturityDate)}` : null].filter(Boolean).join(", "), value: v.value }] : []; }),
    ...(portfolio.loans ?? []).map((l) => ({ id: l.id, group: "Loans to repay", name: l.name, more: [l.kind, l.owner].filter(Boolean).join(", "), value: loanBalance(l, today) })),
  ];
  const bad = (id: string) => Boolean(where[id]?.trim()) && !label.safeParse(where[id]).success;
  const save = () => { if (!lines.some((l) => bad(l.id))) onSave(Object.fromEntries(Object.entries(where).filter(([id, v]) => v.trim() && lines.some((l) => l.id === id)).map(([id, v]) => [id, v.trim()]))); };
  if (!lines.length) return <Card><CardTitle>Family File</CardTitle><p className="mt-2 text-muted-foreground">Add what you own first. This then turns it into a printed list for your family.</p></Card>;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><CardTitle>Family File</CardTitle><CardDescription>A printed list of what exists and where the papers are. Families often lose money simply because nobody knew about it.</CardDescription></div>
        <Button onClick={() => { save(); setPrinting(true); }}><Printer />Print or save as PDF</Button>
      </div>
      <p className="mt-4 max-w-prose rounded-xl bg-muted p-4">Do not type account numbers, PINs or passwords here. The printed page has blank columns for account numbers and nominees, to fill in by hand. Never write a PIN or password on it.</p>
      <Checkbox className="mt-4" label="Print the values too" checked={amounts} onChange={(e) => setAmounts(e.target.checked)} />
      <ul className="mt-4 divide-y">
        {lines.map((l) => (
          <li key={l.id} className="grid items-center gap-x-6 gap-y-2 py-3 md:grid-cols-2">
            <label htmlFor={`ff-${l.id}`} className="min-w-0"><span className="block break-words font-medium">{l.name}</span><span className="block text-sm text-muted-foreground">{l.more}</span></label>
            <div><Input id={`ff-${l.id}`} placeholder="Where the papers are" autoComplete="off" maxLength={100} aria-invalid={bad(l.id)} value={where[l.id] ?? ""} onChange={(e) => setWhere({ ...where, [l.id]: e.target.value })} onBlur={save} />{bad(l.id) && <p className="mt-1 text-xs text-rose-700">{label.safeParse(where[l.id]).error?.issues[0].message}</p>}</div>
          </li>
        ))}
      </ul>
      {printing && <Sheet lines={lines} where={where} amounts={amounts} today={today} onDone={() => setPrinting(false)} />}
    </Card>
  );
}

function Sheet({ lines, where, amounts, today, onDone }: { lines: Line[]; where: Record<string, string>; amounts: boolean; today: string; onDone(): void }) {
  useEffect(() => {
    const title = document.title;
    document.title = `Family file ${today}`;
    const finish = () => { document.title = title; onDone(); };
    window.addEventListener("afterprint", finish, { once: true });
    const open = setTimeout(() => window.print(), 60);
    return () => { clearTimeout(open); window.removeEventListener("afterprint", finish); document.title = title; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const cell = { padding: "7px 8px", border: "1px solid #c3ccd9", verticalAlign: "top" as const };
  const groups = [...new Set(lines.map((l) => l.group))];
  return createPortal(
    <article className="report num" style={{ color: "#0f172a", fontSize: 12, lineHeight: 1.45 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "end", borderBottom: "2px dashed #e08a00", paddingBottom: 10 }}><h1 style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>Family file</h1><p>As of {formatDate(today)}</p></header>
      <p style={{ margin: "12px 0" }}>Keep this with your important papers and tell one person you trust where it is. Print a new one when something changes.</p>
      {groups.map((g) => (
        <section key={g} style={{ marginTop: 14 }}>
          <h2 style={{ fontSize: 14, fontWeight: 700, marginBottom: 5, breakAfter: "avoid" }}>{g}</h2>
          <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
            <thead><tr style={{ textAlign: "left" }}><th style={{ ...cell, width: "31%" }}>What</th>{amounts && <th style={{ ...cell, width: "14%" }}>{g === "Loans to repay" ? "Owed" : "Value"}</th>}<th style={{ ...cell, width: "23%" }}>Where the papers are</th><th style={cell}>Account or policy number (by hand)</th><th style={cell}>Nominee (by hand)</th></tr></thead>
            <tbody>{lines.filter((l) => l.group === g).map((l) => <tr key={l.id} style={{ breakInside: "avoid" }}><td style={{ ...cell, overflowWrap: "anywhere" }}><strong>{l.name}</strong><br /><span style={{ color: "#526079" }}>{l.more}</span></td>{amounts && <td style={cell}>{formatInr(l.value)}</td>}<td style={{ ...cell, overflowWrap: "anywhere" }}>{where[l.id]}</td><td style={cell} /><td style={cell} /></tr>)}</tbody>
          </table>
        </section>
      ))}
      <section style={{ marginTop: 18, breakInside: "avoid" }}>
        <h2 style={{ fontSize: 14, fontWeight: 700, marginBottom: 5 }}>People to call (by hand)</h2>
        <table style={{ width: "100%", borderCollapse: "collapse" }}><tbody>{["Bank branch", "Insurance agent or branch", "Tax or legal help", "Employer's HR"].map((x) => <tr key={x}><td style={{ ...cell, width: "31%" }}>{x}</td><td style={cell} /></tr>)}</tbody></table>
      </section>
      <section style={{ marginTop: 16, breakInside: "avoid" }}>
        <h2 style={{ fontSize: 14, fontWeight: 700, marginBottom: 5 }}>First steps for the family</h2>
        <ol style={{ paddingLeft: 18, listStyle: "decimal" }}><li>Get several certified copies of the death certificate. Each bank, insurer and fund house asks for one.</li><li>Tell the insurers first, and ask each for its claim form in writing.</li><li>Tell each bank and lender. Ask lenders whether the loan was insured.</li><li>Never share an OTP or pay a fee to anyone who calls and offers to release money.</li></ol>
      </section>
      <p style={{ marginTop: 14, color: "#526079" }}>Made with ArthaGuard, from what the owner typed in. It is not a will and gives nobody a right to the money.</p>
    </article>, document.body);
}
