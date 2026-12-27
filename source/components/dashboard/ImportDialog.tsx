"use client";
import { Download, Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { holdingsFromCsv, holdingsToCsv, type CsvResult } from "@/lib/csv";
import { createSamplePortfolio } from "@/lib/samplePortfolio";
import type { Holding } from "@/lib/types";

export function downloadCsv(name: string, holdings: readonly Holding[], today: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", holdingsToCsv(holdings, today)], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

interface Props { today: string; onImport(h: Holding[], how: "add" | "replace"): void; onSample(): void; onClose(): void }

export function ImportDialog({ today, onImport, onSample, onClose }: Props) {
  const [result, setResult] = useState<(CsvResult & { file: string }) | null>(null);

  async function read(file: File | undefined) {
    if (!file) return;
    if (file.size > 1_000_000) return setResult({ file: file.name, holdings: [], errors: [{ line: 0, message: "This file is over 1 MB. Use the template layout." }] });
    setResult({ file: file.name, ...holdingsFromCsv(await file.text(), today, () => crypto.randomUUID()) });
  }

  const n = result?.holdings.length ?? 0;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Import holdings" description="The file is read in this browser and is not uploaded anywhere.">
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-slate-700 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
          <Upload aria-hidden className="size-4" />Choose CSV file
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <Button variant="outline" onClick={() => downloadCsv("arthaguard-template.csv", createSamplePortfolio(today).holdings, today)}><Download />Get template</Button>
      </div>

      {result && (
        <div aria-live="polite" className="mt-5 rounded-lg border p-4">
          <p className="break-words font-medium">{result.file}: {n} holding{n === 1 ? "" : "s"} ready{result.errors.length ? `, ${result.errors.length} row${result.errors.length === 1 ? "" : "s"} skipped` : ""}</p>
          {result.errors.length > 0 && (
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm text-rose-800">
              {result.errors.map((e) => <li key={`${e.line}-${e.message}`}>{e.line ? `Line ${e.line}: ` : ""}{e.message}</li>)}
            </ul>
          )}
          {n > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => onImport(result.holdings, "replace")}>Replace my holdings</Button>
              <Button variant="outline" onClick={() => onImport(result.holdings, "add")}>Add to my holdings</Button>
            </div>
          )}
        </div>
      )}

      <div className="mt-6 border-t pt-4 text-sm">
        <p className="text-muted-foreground">Just looking around? The sample is an invented Indian portfolio covering every section.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={onSample}>Load the sample portfolio</Button>
      </div>
    </Dialog>
  );
}
