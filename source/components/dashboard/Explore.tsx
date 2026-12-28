"use client";
import { LoaderCircle, Plus, X } from "lucide-react";
import { Tabs } from "radix-ui";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { bankCautions, coinCautions, fundCautions } from "@/lib/cautions";
import { ASSET_TYPES, postTaxRate, type AssetType } from "@/lib/catalog";
import { daysBetween } from "@/lib/dates";
import { formatDate, formatPct, formatPrice, shortInr } from "@/lib/format";
import { t } from "@/lib/i18n";
import { categoryOf, errorText, fundHistory, fundStats, topCoins, type Coin, type FundHistory, type FundStats } from "@/lib/marketData";
import { effectiveTaxPct, postTaxYieldPct, realReturnPct } from "@/lib/mathEngine";
import { RATES } from "@/lib/rates";
import type { BucketId, Holding, PortfolioAnalysis, RiskRating, Settings } from "@/lib/types";
import { CautionList } from "./Cautions";
import { DataTable, type Column } from "./DataTable";
import { FundCheck } from "./FundCheck";
import { FundSearch } from "./FundSearch";
import type { Prefill } from "./HoldingForm";
import { Rich } from "./Rich";
import { PolicyChecker } from "./PolicyChecker";
import { ScamCheck } from "./ScamCheck";
import { Return, RiskBadge, showActiveTab } from "./shared";

type Add = (bucket: BucketId, prefill: Prefill) => void;
interface Props { holdings: readonly Holding[]; analysis: PortfolioAnalysis; code?: string; settings: Settings; today: string; onAdd: Add }

const TABS = [["types", "All types"], ["banks", "Bank FD rates"], ["funds", "Mutual funds"], ["fundcheck", "Fund check"], ["crypto", "Crypto"], ["policy", "LIC and insurance"], ["scam", "Scam check"]] as const;

export function Explore({ initial = "types", ...props }: Props & { initial?: string }) {
  return (
    <Card>
      <CardTitle>{t("Explore investments")}</CardTitle>
      <CardDescription>Facts to compare. The order depends only on the column you sort by.</CardDescription>
      <Tabs.Root defaultValue={initial} className="mt-4">
        <Tabs.List ref={showActiveTab} aria-label="Kind of investment" className="flex gap-1 relative overflow-x-auto border-b">
          {TABS.map(([v, l]) => (
            <Tabs.Trigger key={v} value={v} className="-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-muted-foreground -outline-offset-2 data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-foreground">{l}</Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="types" className="pt-4"><Types {...props} /></Tabs.Content>
        <Tabs.Content value="banks" className="pt-4"><Banks {...props} /></Tabs.Content>
        <Tabs.Content value="funds" className="pt-4"><Funds {...props} /></Tabs.Content>
        <Tabs.Content value="fundcheck" className="pt-4"><FundCheck holdings={props.holdings} analysis={props.analysis} settings={props.settings} today={props.today} initialCode={props.code} /></Tabs.Content>
        <Tabs.Content value="crypto" className="pt-4"><Crypto {...props} /></Tabs.Content>
        <Tabs.Content value="policy" className="pt-4"><PolicyChecker {...props} /></Tabs.Content>
        <Tabs.Content value="scam" className="pt-4"><ScamCheck /></Tabs.Content>
      </Tabs.Root>
    </Card>
  );
}

const RISK: Record<RiskRating, number> = { Low: 0, Moderate: 1, High: 2, "Very High": 3 };
export const Stale = ({ until, today }: { until: string; today: string }) =>
  today > until ? <p className="mb-3 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-950">These rates were valid until {formatDate(until)}. Check the current rate before relying on them.</p> : null;

function Types({ settings, today }: Props) {
  const [group, setGroup] = useState("All");
  const cols: Column<AssetType>[] = [
    { label: "Type", cell: (t) => <>{t.name}<span className="block font-normal text-muted-foreground">{t.group}</span></>, sort: (t) => t.name, ascFirst: true },
    { label: "Rate now", right: true, sort: (t) => t.rate(5), cell: (t) => { const r = t.rate(5); return r === null ? <span className="text-muted-foreground">Not fixed</span> : <>{formatPct(r, 2)}{t.rateNote && <span className="block text-xs text-muted-foreground">{t.rateNote}</span>}</>; } },
    { label: "After tax", right: true, sort: (t) => postTaxRate(t, 5, settings), cell: (t) => { const r = postTaxRate(t, 5, settings); return r === null ? "" : formatPct(r, 2); } },
    { label: "After inflation", right: true, sort: (t) => postTaxRate(t, 5, settings), cell: (t) => { const r = postTaxRate(t, 5, settings); return r === null ? "" : <Return pct={realReturnPct(r, settings.inflationPct)} />; } },
    { label: "Lock-in", sort: (t) => t.lockYears, ascFirst: true, cell: (t) => t.lockText },
    { label: "Tax", cell: (x) => <Rich text={x.taxText} /> },
    { label: "Protection", cell: (x) => <Rich text={x.protection} /> },
    { label: "Risk", sort: (t) => RISK[t.risk], ascFirst: true, cell: (t) => <RiskBadge risk={t.risk} /> },
    { label: "Watch for", cell: (t) => <span className="block min-w-44">{t.who ? `${t.who.text}. ` : ""}{t.watch}</span> },
  ];
  const groups = ["All", ...new Set(ASSET_TYPES.map((t) => t.group))];
  return (
    <>
      <Stale until={RATES.smallSavings.validUntil} today={today} />
      <Field id="x-group" label="Show" className="mb-3 max-w-60">{(a) => <Select {...a} value={group} onChange={(e) => setGroup(e.target.value)}>{groups.map((g) => <option key={g}>{g}</option>)}</Select>}</Field>
      <DataTable label="Types of investment" minWidth="70rem" rowKey={(t) => t.id} columns={cols} rows={ASSET_TYPES.filter((t) => group === "All" || t.group === group)} initial={{ col: 1, desc: true }} />
      <p className="mt-3 max-w-prose text-sm text-muted-foreground">Government scheme rates are for {RATES.smallSavings.period}, shown for a 5-year term where it matters. After-tax figures use your {settings.taxSlabPct}% slab. Types without a fixed rate have none shown, because past growth does not say what comes next.</p>
    </>
  );
}

type Bank = (typeof RATES.bankFd.banks)[number];

function Banks({ settings, today }: Props) {
  const [term, setTerm] = useState<"y1" | "y3" | "y5">("y3");
  const [kind, setKind] = useState("All");
  const [own, setOwn] = useState("");
  const after = (r: number) => postTaxYieldPct(r, effectiveTaxPct(settings.taxSlabPct, settings.includeCess));
  const cols: Column<Bank>[] = [
    { label: "Bank", cell: (b) => <>{b.name}<span className="block font-normal text-muted-foreground">{b.type}</span></>, sort: (b) => b.name, ascFirst: true },
    ...(["y1", "y3", "y5"] as const).map((k): Column<Bank> => ({ label: `${k[1]} year${k === "y1" ? "" : "s"}`, right: true, cell: (b) => <span className={k === term ? "font-semibold" : ""}>{formatPct(b[k], 2)}</span>, sort: (b) => b[k] })),
    { label: "After tax", right: true, cell: (b) => formatPct(after(b[term]), 2), sort: (b) => after(b[term]) },
    { label: "After inflation", right: true, cell: (b) => <Return pct={realReturnPct(after(b[term]), settings.inflationPct)} />, sort: (b) => after(b[term]) },
    { label: "Cautions", cell: (b) => <CautionList items={bankCautions(b, term)} tight /> },
  ];
  const ownRate = Number(own);
  const ok = own.trim() !== "" && ownRate > 0 && ownRate <= 25;
  return (
    <>
      <div className="mb-3 grid gap-4 sm:grid-cols-3">
        <Field id="b-term" label="Term for after-tax figures">{(a) => <Select {...a} value={term} onChange={(e) => setTerm(e.target.value as typeof term)}><option value="y1">1 year</option><option value="y3">3 years</option><option value="y5">5 years</option></Select>}</Field>
        <Field id="b-kind" label="Kind of bank">{(a) => <Select {...a} value={kind} onChange={(e) => setKind(e.target.value)}>{["All", ...new Set(RATES.bankFd.banks.map((b) => b.type))].map((k) => <option key={k}>{k}</option>)}</Select>}</Field>
        <Field id="b-own" label="Rate your bank offers (%)" hint={ok ? `${formatPct(after(ownRate), 2)} after tax, ${formatPct(realReturnPct(after(ownRate), settings.inflationPct), 1, true)} after inflation` : "See it after tax and inflation"}>{(a) => <Input {...a} inputMode="decimal" value={own} onChange={(e) => setOwn(e.target.value)} />}</Field>
      </div>
      <DataTable label="Bank fixed deposit rates" minWidth="54rem" rowKey={(b) => b.name} columns={cols} rows={RATES.bankFd.banks.filter((b) => kind === "All" || b.type === kind)} initial={{ col: 0, desc: false }} />
      <p className="mt-3 max-w-prose text-sm text-muted-foreground">Dated rates, collected on {formatDate(RATES.bankFd.asOf)} for regular customers. They are not live, so check with the bank. Senior citizens usually get about 0.5 points more. Each bank is insured to ₹5L per depositor, interest included, so a higher rate does not mean more protection.</p>
      {daysBetween(RATES.bankFd.asOf, today) > 45 && <p className="mt-3 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-950">These rates are more than 45 days old, and banks may have changed them.</p>}
    </>
  );
}

function Funds({ holdings, onAdd }: Props) {
  const [rows, setRows] = useState<{ h: FundHistory; s: FundStats }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function pick(code: string) {
    setBusy(code);
    setError(null);
    try {
      const h = await fundHistory(code);
      const s = fundStats(h);
      setRows((r) => (r.some((x) => x.h.code === code) ? r : [...r, { h, s }]));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }
  type Row = (typeof rows)[number];
  const ret = (label: string, get: (s: FundStats) => number | null): Column<Row> => ({ label, right: true, sort: (r) => get(r.s), cell: (r) => { const v = get(r.s); return v === null ? <span className="text-muted-foreground">Too new</span> : <Return pct={v} />; } });
  const cols: Column<Row>[] = [
    { label: "Fund", cell: (r) => <>{r.h.name}<span className="block font-normal text-muted-foreground">{r.h.category}</span></>, sort: (r) => r.h.name, ascFirst: true },
    ret("1 year", (s) => s.y1), ret("3 years, yearly", (s) => s.y3), ret("5 years, yearly", (s) => s.y5),
    { label: "Worst fall in 5 years", right: true, sort: (r) => r.s.worstFallPct, cell: (r) => <Return pct={r.s.worstFallPct} /> },
    { label: "Latest NAV", right: true, cell: (r) => <>₹{r.s.latest.nav.toFixed(2)}<span className="block text-xs text-muted-foreground">{formatDate(r.s.latest.date)}</span></> },
    { label: "Cautions", cell: (r) => <CautionList items={fundCautions(r.s, categoryOf(r.h.category, r.h.name).category, holdings)} tight /> },
    { label: "Actions", cell: (r) => (
      <span className="flex gap-1">
        <Button variant="outline" size="sm" onClick={() => onAdd("mutualFund", { schemeName: r.h.name.slice(0, 120), amfiCode: r.h.code, category: categoryOf(r.h.category, r.h.name).category })}><Plus />I own this</Button>
        <Button variant="ghost" size="icon" aria-label={`Remove ${r.h.name}`} onClick={() => setRows((x) => x.filter((y) => y !== r))}><X /></Button>
      </span>
    ) },
  ];
  return (
    <>
      <p className="mb-3 max-w-prose">Search any Indian mutual fund and put its past results side by side.</p>
      <FundSearch picked={rows.map((r) => r.h.code)} onPick={(h) => void pick(String(h.schemeCode))} />
      <div aria-live="polite" className="mt-3 text-sm">
        {busy && <p className="flex items-center gap-2"><LoaderCircle aria-hidden className="size-4 animate-spin" />Loading the fund history</p>}
        {error && <p className="text-rose-700">{error}</p>}
      </div>
      {rows.length > 0 && <div className="mt-4"><DataTable label="Fund comparison" minWidth="70rem" rowKey={(r) => r.h.code} columns={cols} rows={rows} /></div>}
      <p className="mt-3 max-w-prose text-sm text-muted-foreground">NAVs come out once a day, so the latest one is from the last working day. Results are before tax and exit load, from daily NAVs on mfapi.in. Past results do not show what comes next. The yearly fee (expense ratio) is already inside the NAV; the free data does not list it separately.</p>
    </>
  );
}

function Crypto({ onAdd }: Props) {
  const [coins, setCoins] = useState<Coin[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(25);
  useEffect(() => {
    let live = true;
    topCoins().then((c) => live && setCoins(c), (e) => live && setError(errorText(e)));
    return () => { live = false; };
  }, [attempt]);
  if (error) return <div><p className="text-rose-700">{error}</p><Button variant="outline" className="mt-3" onClick={() => { setError(null); setAttempt(attempt + 1); }}>Try again</Button></div>;
  if (!coins) return <p role="status" className="flex items-center gap-2"><LoaderCircle aria-hidden className="size-4 animate-spin" />Loading 250 tokens</p>;
  const q = query.trim().toLowerCase();
  const rows = coins.filter((c) => !q || c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q));
  const pct = (label: string, get: (c: Coin) => number | null): Column<Coin> => ({ label, right: true, sort: get, cell: (c) => { const v = get(c); return v === null ? "" : <Return pct={v} />; } });
  const cols: Column<Coin>[] = [
    { label: "Token", cell: (c) => <>{c.name}<span className="block font-normal text-muted-foreground">{c.symbol}</span></>, sort: (c) => c.name, ascFirst: true },
    { label: "Size rank", right: true, sort: (c) => c.rank, ascFirst: true, cell: (c) => c.rank },
    { label: "Price", right: true, sort: (c) => c.price, cell: (c) => formatPrice(c.price) },
    pct("24 hours", (c) => c.change1d),
    { label: "Market size", right: true, sort: (c) => c.marketCap, cell: (c) => shortInr(c.marketCap) },
    pct("Past year", (c) => c.change1y), pct("Below its peak", (c) => c.fromPeakPct),
    { label: "Cautions", cell: (c) => <CautionList items={coinCautions(c)} tight /> },
    { label: "Actions", cell: (c) => <Button variant="outline" size="sm" onClick={() => onAdd("crypto", { symbol: c.symbol.slice(0, 20), coinId: c.id })}><Plus />I own this</Button> },
  ];
  return (
    <>
      <p className="mb-3 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-950">Crypto is unregulated in India. Gains are taxed at 30%, 1% TDS is withheld on sales, and losses cannot be set off.</p>
      <Field id="c-q" label="Find a token" className="mb-3 max-w-xs">{(a) => <Input {...a} value={query} onChange={(e) => { setQuery(e.target.value); setShown(25); }} placeholder="Name or symbol" />}</Field>
      {rows.length ? <DataTable label="Crypto tokens" minWidth="68rem" rowKey={(c) => c.id} columns={cols} rows={rows} limit={shown} initial={{ col: 1, desc: false }} /> : <p>No token in the largest 250 matches that.</p>}
      {rows.length > shown && <Button variant="outline" size="sm" className="mt-3" onClick={() => setShown(shown + 50)}>Show more ({rows.length - shown} left)</Button>}
      <p className="mt-3 max-w-prose text-sm text-muted-foreground">The 250 largest tokens by market size, from CoinGecko. Being on this list says nothing about safety.</p>
    </>
  );
}
