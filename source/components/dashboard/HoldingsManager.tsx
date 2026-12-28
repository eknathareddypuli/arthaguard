"use client";
import { Download, FileUp, Pencil, Plus, Trash2 } from "lucide-react";
import { Tabs } from "radix-ui";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { holdingCautions } from "@/lib/cautions";
import { formatDate, formatInr } from "@/lib/format";
import { holdingTag } from "@/lib/freshness";
import { BUCKET_ORDER } from "@/lib/mathEngine";
import type { BucketId, Holding, PortfolioAnalysis, PriceBook, Settings } from "@/lib/types";
import { downloadCsv, ImportDialog } from "./ImportDialog";
import { t } from "@/lib/i18n";
import { getPrefs } from "@/lib/prefs";
import { CautionList } from "./Cautions";
import { BUCKET_ICONS } from "./icons";
import { Rich } from "./Rich";
import { bucketName, PriceTag, Return } from "./shared";

interface Props {
  holdings: Holding[]; analysis: PortfolioAnalysis; prices: PriceBook; settings: Settings; today: string;
  onEdit(bucket: BucketId, holding: Holding | null): void; onRemove(id: string, name: string): void;
  onReplace(h: Holding[], message: string): void; onSample(): void;
}

function details(h: Holding): string {
  if (h.bucket === "bank") {
    const amount = h.schemeType === "RD" ? `${formatInr(h.principal)} a month` : formatInr(h.principal);
    return `${h.schemeType}, ${amount} at ${h.ratePct}%${h.maturityDate ? `, matures ${formatDate(h.maturityDate)}` : ""}`;
  }
  if (h.bucket === "mutualFund") return `${h.category}, ${formatInr(h.invested)} invested`;
  if (h.bucket === "insurance") return `${formatInr(h.annualPremium)} a year for ${h.premiumYears} years, ${formatInr(h.maturityAmount)} expected on ${formatDate(h.maturityDate)}`;
  if (h.bucket === "other") return `${h.kind}, ${formatInr(h.invested)} put in${h.ratePct === null ? "" : `, ${h.ratePct}% a year`}${h.grams ? `, ${getPrefs().private ? "weight hidden" : `${h.grams} g of ${h.purity ?? 24}K`}` : ""}`;
  if (getPrefs().private) return `Quantity hidden, ${h.venue}`;
  return `${h.quantity} at ${h.buyCurrency === "INR" ? "₹" : ""}${h.buyPrice.toLocaleString("en-IN")}${h.buyCurrency === "USDT" ? " USDT" : ""}, ${h.venue}`;
}

export function HoldingsManager({ holdings, analysis, prices, settings, today, onEdit, onRemove, onReplace, onSample }: Props) {
  const [tab, setTab] = useState<BucketId>("bank");
  const [importing, setImporting] = useState(false);
  const valuation = new Map(analysis.holdings.map((h) => [h.id, h]));

  return (
    <Card id="holdings" className="scroll-mt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>{t("Your holdings")}</CardTitle>
          <CardDescription>Saved in this browser only.</CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setImporting(true)}><FileUp />{t("Import")}</Button>
          <Button variant="outline" size="sm" disabled={!holdings.length} onClick={() => downloadCsv("arthaguard-holdings.csv", holdings, today)}><Download />{t("Export")}</Button>
        </div>
      </div>

      <Tabs.Root value={tab} onValueChange={(t) => setTab(t as BucketId)} className="mt-4">
        <Tabs.List aria-label="Holding type" className="flex gap-1 relative overflow-x-auto border-b">
          {BUCKET_ORDER.map((b) => (
            <Tabs.Trigger key={b} value={b} className="-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-muted-foreground -outline-offset-2 data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-foreground">
              {bucketName(b)} <span className="num">{holdings.filter((h) => h.bucket === b).length}</span>
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {BUCKET_ORDER.map((b) => {
          const rows = holdings.filter((h) => h.bucket === b);
          const Icon = BUCKET_ICONS[b];
          return (
            <Tabs.Content key={b} value={b} className="pt-1">
              {rows.length === 0 && <p className="py-6 text-muted-foreground">Nothing here yet. Add a holding or import a CSV file.</p>}
              <ul className="divide-y">
                {rows.map((h) => {
                  const v = valuation.get(h.id);
                  if (!v) return null;
                  return (
                    <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 py-4 md:grid-cols-[minmax(0,1fr)_11rem_auto]">
                      <div className="flex min-w-0 gap-3">
                        <span className="mt-0.5 hidden shrink-0 text-muted-foreground sm:block"><Icon /></span>
                        <div className="min-w-0">
                        <p className="break-words font-semibold">{v.label}</p>
                        <p className="num text-sm text-muted-foreground">{details(h)}</p>
                        <CautionList className="mt-2.5" items={holdingCautions(h, v, { holdings, analysis, settings, prices, today })} fold />
                        <details className="mt-2 text-sm"><summary className="w-fit text-muted-foreground underline decoration-slate-400 underline-offset-4">Tax and rules</summary><ul className="mt-1.5 max-w-prose space-y-0.5">{v.notes.filter(Boolean).map((n) => <li key={n}><Rich text={n} /></li>)}</ul></details>
                        </div>
                      </div>
                      <div className="num col-start-1 row-start-2 md:col-start-2 md:row-start-1 md:text-right">
                        <p className="font-semibold">{formatInr(v.value)}</p>
                        {v.dayChangeInr !== null && <p className="text-sm"><Return pct={(v.dayChangeInr / (v.value - v.dayChangeInr)) * 100} digits={2} /> <span className="text-muted-foreground">({v.dayChangeInr < 0 ? "-" : "+"}{formatInr(Math.abs(v.dayChangeInr))})</span></p>}
                        <PriceTag {...holdingTag(h, v, prices)} />
                        <p className="text-sm"><Return pct={v.postTaxPct} /> post-tax{v.annualised ? " a year" : ""}</p>
                      </div>
                      <div className="col-start-2 row-start-1 flex md:col-start-3">
                        <Button variant="ghost" size="icon" aria-label={`Edit ${v.label} ${v.subType}`} onClick={() => onEdit(b, h)}><Pencil /></Button>
                        <Button variant="ghost" size="icon" aria-label={`Remove ${v.label} ${v.subType}`} onClick={() => onRemove(h.id, v.label)}><Trash2 /></Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Button variant="outline" className="mt-2" onClick={() => onEdit(b, null)}>
                <Plus />Add {{ bank: "bank scheme", mutualFund: "mutual fund", crypto: "crypto", insurance: "insurance policy", other: "retirement, gold or shares" }[b]}
              </Button>
            </Tabs.Content>
          );
        })}
      </Tabs.Root>

      {importing && (
        <ImportDialog
          today={today}
          onClose={() => setImporting(false)}
          onSample={() => { onSample(); setImporting(false); }}
          onImport={(list, how) => {
            onReplace(how === "add" ? [...holdings, ...list] : list, `Imported ${list.length} holding${list.length === 1 ? "" : "s"}.`);
            setImporting(false);
          }}
        />
      )}
    </Card>
  );
}
