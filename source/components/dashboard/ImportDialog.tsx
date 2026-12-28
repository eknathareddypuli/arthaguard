"use client";
import { Download, Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { download, fromBackup } from "@/lib/backup";
import { mergeShares, readBrokerFile, sharesFrom, type BrokerFile } from "@/lib/broker";
import { holdingsFromCsv, holdingsToCsv, type CsvResult } from "@/lib/csv";
import { formatDate } from "@/lib/format";
import { createSamplePortfolio } from "@/lib/samplePortfolio";
import { OWNERS, type Holding, type Owner, type Portfolio } from "@/lib/types";
import { StatementImport } from "./StatementImport";
import { holdingSchema } from "@/lib/validation";

export const downloadCsv = (name: string, holdings: readonly Holding[], today: string) => download(name, ["\uFEFF", holdingsToCsv(holdings, today)], "text/csv;charset=utf-8");

interface Props { today: string; holdings: readonly Holding[]; onImport(h: Holding[], message: string): void; onRestore(p: Portfolio): void; onSample(): void; onClose(): void }
type Result = { file: string } & (
  | { kind: "error"; message: string }
  | { kind: "csv"; csv: CsvResult }
  | { kind: "backup"; backup: Portfolio }
  | { kind: "broker"; broker: BrokerFile }
  | { kind: "pdf"; data: ArrayBuffer }
);
const s = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function ImportDialog({ today, holdings, onImport, onRestore, onSample, onClose }: Props) {
  const [r, setR] = useState<Result | null>(null);

  async function read(file: File | undefined) {
    if (!file) return;
    const name = file.name;
    if (file.size > 15_000_000) return setR({ file: name, kind: "error", message: "This file is over 15 MB. A statement or holdings file is much smaller, so check that it is the right one." });
    try {
      const buf = await file.arrayBuffer();
      if (new TextDecoder().decode(buf.slice(0, 1024)).includes("%PDF-")) return setR({ file: name, kind: "pdf", data: buf });
      const text = new TextDecoder().decode(buf);
      if (text.trimStart().startsWith("{")) {
        const backup = fromBackup(text);
        return setR(backup ? { file: name, kind: "backup", backup } : { file: name, kind: "error", message: "This is not an ArthaGuard backup, or it is damaged." });
      }
      // The site's own CSV names its first column "bucket".
      if (/^\uFEFF?"?bucket"?,/i.test(text)) return setR({ file: name, kind: "csv", csv: holdingsFromCsv(text, today, () => crypto.randomUUID()) });
      const broker = await readBrokerFile(buf, today);
      setR(broker ? { file: name, kind: "broker", broker } : { file: name, kind: "error", message: "No table with a share name, a quantity and an average price was found. Use the holdings file, not the tradebook or a contract note. An old .xls file must be saved as .xlsx or CSV first." });
    } catch { setR({ file: name, kind: "error", message: "This file could not be read. If it has a password, save a copy without one." }); }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Import" description="The file is read in this browser and is not uploaded anywhere.">
      <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-slate-700 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
        <Upload aria-hidden className="size-4" />Choose a file
        <input type="file" accept=".pdf,.csv,.xlsx,.json,application/pdf,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {!r && (
        <dl className="mt-5 space-y-3">
          <div><dt className="font-semibold">Your fund statement</dt><dd className="text-muted-foreground">A PDF from CAMS or KFintech that lists every fund in your name. On camsonline.com, ask for the Consolidated Account Statement. Choose Detailed, and a period from the day you first invested. It arrives by email.</dd></div>
          <div><dt className="font-semibold">Your broker&apos;s holdings file</dt><dd className="text-muted-foreground">Excel or CSV, from Zerodha, Groww or another broker. Look for Holdings, then Download.</dd></div>
          <div><dt className="font-semibold">An ArthaGuard backup</dt><dd className="text-muted-foreground">Brings back everything: holdings, loans, goals and monthly records.</dd></div>
          <div><dt className="font-semibold">A CSV in our layout</dt><dd className="text-muted-foreground">For many holdings at once. <button type="button" className="font-medium text-foreground underline underline-offset-4" onClick={() => downloadCsv("arthaguard-template.csv", createSamplePortfolio(today).holdings, today)}><Download aria-hidden className="mr-1 inline size-3.5" />Get the template</button></dd></div>
        </dl>
      )}

      {r && (
        <div aria-live="polite" className="mt-5 rounded-lg border p-4">
          <p className="break-words font-medium">{r.file}</p>
          {r.kind === "error" && <p className="mt-1 text-rose-700">{r.message}</p>}
          {r.kind === "backup" && (
            <>
              <p className="mt-1">{s(r.backup.holdings.length, "holding")}, {s(r.backup.loans?.length ?? 0, "loan")}, {s(r.backup.goals?.length ?? 0, "goal")} and {s(r.backup.history?.length ?? 0, "monthly record")}{r.backup.changedOn ? `, last changed on ${formatDate(r.backup.changedOn)}` : ""}.</p>
              <p className="mt-1 text-sm text-muted-foreground">This takes the place of everything here now.</p>
              <Button className="mt-4" onClick={() => onRestore(r.backup)}>Restore this backup</Button>
            </>
          )}
          {r.kind === "csv" && (
            <>
              <p className="mt-1">{s(r.csv.holdings.length, "holding")} ready{r.csv.errors.length ? `, ${s(r.csv.errors.length, "row")} skipped` : ""}</p>
              {r.csv.errors.length > 0 && <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm text-rose-800">{r.csv.errors.map((e) => <li key={`${e.line}-${e.message}`}>{e.line ? `Line ${e.line}: ` : ""}{e.message}</li>)}</ul>}
              {r.csv.holdings.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button onClick={() => onImport(r.csv.holdings, `Imported ${s(r.csv.holdings.length, "holding")}.`)}>Replace my holdings</Button>
                  <Button variant="outline" onClick={() => onImport([...holdings.filter((h) => !h.id.startsWith("s-")), ...r.csv.holdings], `Imported ${s(r.csv.holdings.length, "holding")}.`)}>Add to my holdings</Button>
                </div>
              )}
            </>
          )}
          {r.kind === "pdf" && <StatementImport key={r.file} data={r.data} holdings={holdings} onImport={onImport} />}
          {r.kind === "broker" && <Broker key={r.file} file={r.broker} today={today} holdings={holdings} onImport={onImport} />}
        </div>
      )}

      <div className="mt-6 border-t pt-4 text-sm">
        <p className="text-muted-foreground">Just looking around? The sample is an invented Indian portfolio covering every section.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={onSample}>Load the sample portfolio</Button>
      </div>
    </Dialog>
  );
}

function Broker({ file, today, holdings, onImport }: { file: BrokerFile; today: string; holdings: readonly Holding[]; onImport: Props["onImport"] }) {
  const [months, setMonths] = useState("");
  const [priceOn, setPriceOn] = useState(file.priceOn ?? today);
  const [owner, setOwner] = useState<Owner>("Self");
  const [tried, setTried] = useState(false);
  const n = Number(months);
  const okMonths = months.trim() !== "" && Number.isInteger(n) && n >= 0 && n <= 600;
  const okDate = priceOn !== "" && priceOn <= today;
  const go = () => {
    setTried(true);
    if (!okMonths || !okDate) return;
    const made = sharesFrom(file.rows, { months: n, priceOn, owner, today, newId: () => crypto.randomUUID() });
    const valid = made.filter((h) => holdingSchema.safeParse(h).success);
    // The sample's invented rows go, so they never mix with real ones.
    const m = mergeShares(holdings.filter((h) => !h.id.startsWith("s-")), valid.slice(0, 480));
    const lost = made.length - valid.length;
    onImport(m.holdings, `${[m.added && `${s(m.added, "share")} added`, m.updated && `${m.updated} updated`, lost && `${lost} could not be used`].filter(Boolean).join(", ")}.`);
  };
  return (
    <>
      <p className="mt-1">{s(file.rows.length, "share")} found{file.skipped.length ? `, ${s(file.skipped.length, "row")} skipped` : ""}. Compare a few with your broker&apos;s app.</p>
      {file.skipped.length > 0 && <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-sm text-rose-800">{file.skipped.map((x) => <li key={x}>{x}</li>)}</ul>}
      {file.rows.length > 0 && (
        <>
          <div className="relative mt-3 max-h-52 overflow-auto rounded-md border" tabIndex={0} role="region" aria-label="Shares found">
            <table className="num w-full text-left text-sm">
              <thead><tr className="border-b text-muted-foreground"><th scope="col" className="px-3 py-2 font-medium">Share</th><th scope="col" className="px-3 py-2 text-right font-medium">Number</th><th scope="col" className="px-3 py-2 text-right font-medium">Bought at</th><th scope="col" className="px-3 py-2 text-right font-medium">Price</th></tr></thead>
              <tbody className="divide-y">{file.rows.map((x, i) => <tr key={i}><th scope="row" className="px-3 py-1.5 font-medium">{x.name}</th><td className="px-3 py-1.5 text-right">{x.quantity.toLocaleString("en-IN")}</td><td className="px-3 py-1.5 text-right">₹{x.buyPrice.toLocaleString("en-IN")}</td><td className="px-3 py-1.5 text-right">₹{x.lastPrice.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field id="br-m" label="Held for about (months)" hint={file.hasLongQty ? "The file says which shares are over a year old. This fills in the rest" : "The file has no buy dates. Correct each share later for the right tax"} error={tried && !okMonths ? "Enter whole months, such as 18" : undefined}>{(a) => <Input {...a} inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} />}</Field>
            <Field id="br-d" label="Prices are from" hint={file.priceOn ? "Date found in the file" : "The day you downloaded it"} error={tried && !okDate ? "Choose a date up to today" : undefined}>{(a) => <Input {...a} type="date" max={today} value={priceOn} onChange={(e) => setPriceOn(e.target.value)} />}</Field>
            <Field id="br-o" label="Whose are they?">{(a) => <Select {...a} value={owner} onChange={(e) => setOwner(e.target.value as Owner)}>{OWNERS.map((o) => <option key={o} value={o}>{o === "Self" ? "Mine" : o}</option>)}</Select>}</Field>
          </div>
          <Button className="mt-4" onClick={go}>Add these shares</Button>
          <p className="mt-2 text-sm text-muted-foreground">Shares you already listed are updated, and keep their buy date and sector.</p>
        </>
      )}
    </>
  );
}
