"use client";
import { Compass, Scale, Target, WalletCards } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { useInstall } from "@/hooks/useInstall";
import { usePortfolio, type PriceStatus } from "@/hooks/usePortfolio";
import { holdingTag, isOld } from "@/lib/freshness";
import { GLOSSARY } from "@/lib/glossary";
import { t } from "@/lib/i18n";
import { analyzePortfolio } from "@/lib/mathEngine";
import { usePrefs } from "@/lib/prefs";
import { isSample } from "@/lib/samplePortfolio";
import type { BucketId, Holding, PriceBook, Settings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CautionCards } from "./CautionCards";
import { MoneyRing } from "./Charts";
import { Compare } from "./Compare";
import { ComparisonTable } from "./ComparisonTable";
import { Explore } from "./Explore";
import { Reminders } from "./Cautions";
import { FitFinder } from "./FitFinder";
import { GuidedStart } from "./GuidedStart";
import { Header, type DialogName } from "./Header";
import { HoldingForm, type Prefill } from "./HoldingForm";
import { HoldingsManager } from "./HoldingsManager";
import { MarketStrip } from "./MarketStrip";
import { Report } from "./Report";
import { RiskChecks } from "./RiskChecks";
import { SettingsDialog } from "./SettingsDialog";
import { StressTest, Timeline } from "./Stories";
import { SummaryBar, WhatIf } from "./SummaryBar";
import { Home } from "../home/Home";

function priceText(prices: PriceBook, status: PriceStatus): { text: string; ok: boolean } {
  if (status === "loading" && !prices.fetchedAt) return { text: "Loading prices", ok: false };
  if (status === "error") return { text: "Prices could not be refreshed", ok: false };
  const now = new Date();
  const old = Object.values(prices.crypto).filter((q) => isOld(q, "crypto", now)).length + Object.values(prices.nav).filter((q) => isOld(q, "nav", now)).length;
  if (old) return { text: `${old} ${old === 1 ? "price is" : "prices are"} old`, ok: false };
  const at = prices.fetchedAt ? new Date(prices.fetchedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "";
  return { text: `Latest prices, ${at}`, ok: true };
}

const hashNow = () => window.location.hash.split("/")[0];
const VIEWS = [["portfolio", "My portfolio", WalletCards], ["compare", "Compare", Scale], ["explore", "Explore", Compass], ["fit", "Find what fits", Target]] as const;
type View = (typeof VIEWS)[number][0] | "welcome";
const viewFromHash = (): View | null => (hashNow() === "#welcome" ? "welcome" : VIEWS.find(([v]) => `#${v}` === hashNow())?.[0] ?? null);

export function Dashboard() {
  usePrefs(); // redraws every label and amount when language or private mode changes
  const p = usePortfolio();
  const install = useInstall();
  const [hash, setHash] = useState<View | null>(null);
  const [address, setAddress] = useState("");
  const [form, setForm] = useState<{ bucket: BucketId; holding: Holding | null; prefill?: Prefill } | null>(null);
  const [guided, setGuided] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [trial, setTrial] = useState<Settings | null>(null);
  const [report, setReport] = useState(false);

  useEffect(() => {
    const sync = () => { setHash(viewFromHash()); setAddress(window.location.hash); setTrial(null); window.scrollTo(0, 0); };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const view: View = hash ?? (p.firstVisit ? "welcome" : "portfolio");

  const analysis = useMemo(
    () => (trial && p.portfolio && p.today ? analyzePortfolio({ ...p.portfolio, settings: trial }, p.prices, p.today) : p.analysis),
    [trial, p.portfolio, p.prices, p.today, p.analysis],
  );
  const sample = p.portfolio !== null && isSample(p.portfolio);
  const startOwn = () => {
    if (sample) p.replaceHoldings([], "Sample data removed.");
    window.location.hash = "portfolio";
    setGuided(true);
  };
  const footer = (
    <div className="sticky bottom-0 z-20 border-t bg-card">
      {view !== "welcome" && (
        <nav aria-label="Main" className="grid grid-cols-4 border-b sm:hidden">
          {VIEWS.map(([v, label, Icon]) => (
            <a key={v} href={`#${v}`} aria-current={view === v ? "page" : undefined} className={cn("relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-center text-[11px] leading-tight text-muted-foreground -outline-offset-2", view === v && "font-semibold text-foreground")}>
              {view === v && <span aria-hidden className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-primary" />}
              <Icon aria-hidden className="size-5" />{t(label)}
            </a>
          ))}
        </nav>
      )}
      <footer className="px-4 py-2 text-center text-xs leading-snug text-muted-foreground">{t("Educational analytics only. Not a SEBI-registered Investment Adviser. Crypto assets are unregulated and subject to 30% VDA tax.")}</footer>
    </div>
  );
  const ready = p.portfolio !== null && analysis !== null && p.today !== null;

  if (!ready) {
    return <><div className="h-[65px] border-b bg-card" /><main role="status" aria-label="Loading your portfolio" className="flex-1" />{footer}</>;
  }
  const portfolio = p.portfolio!;
  const today = p.today!;
  const full = analysis!;
  const byId = new Map(full.holdings.map((v) => [v.id, v]));
  const oldCount = portfolio.holdings.filter((h) => { const v = byId.get(h.id); return v && holdingTag(h, v, p.prices).old; }).length;

  return (
    <>
      <Header
        night={view === "welcome"} status={view === "welcome" ? null : priceText(p.prices, p.priceStatus)} busy={p.priceStatus === "loading"} onRefresh={() => void p.refreshPrices()}
        onDialog={setDialog} onReport={view !== "welcome" && portfolio.holdings.length ? () => setReport(true) : null} onInstall={install}
      >
        {view !== "welcome" && (
          <nav aria-label="Main" className="mx-auto hidden max-w-7xl gap-1 px-4 sm:flex">
            {VIEWS.map(([v, label]) => (
              <a key={v} href={`#${v}`} aria-current={view === v ? "page" : undefined} className={cn("whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-muted-foreground -outline-offset-2 transition-colors hover:text-foreground", view === v && "border-primary font-semibold text-foreground")}>{t(label)}</a>
            ))}
          </nav>
        )}
      </Header>
      {view !== "welcome" && <MarketStrip prices={p.prices} />}

      {view === "welcome" ? (
        <Home
          prices={p.prices} today={today} strip={<MarketStrip prices={p.prices} />}
          onOwn={startOwn}
          onSample={() => { if (p.firstVisit) p.keepSample(); else if (!sample) p.loadSample(); window.location.hash = "portfolio"; }}
        />
      ) : (
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          <h1 className="sr-only">{t(VIEWS.find(([v]) => v === view)![1])}</h1>
          {!p.saved && <p role="alert" className="rounded-lg bg-amber-100 px-4 py-3 text-amber-950">This browser is blocking storage, so changes will be lost when the page closes. Use Export to keep a copy.</p>}
          {sample && (
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-dashed border-amber-500 bg-amber-100 py-2.5 pl-5 pr-2.5 text-amber-950">
              <p className="font-medium">{t("You are viewing sample data")}</p>
              <Button size="sm" className="h-auto min-h-9 whitespace-normal py-1.5" onClick={startOwn}>{t("Use my own")}</Button>
            </div>
          )}
          {view === "compare" ? <Compare holdings={portfolio.holdings} analysis={full} settings={portfolio.settings} today={today} />
            : view === "explore" ? <Explore holdings={portfolio.holdings} initial={address.split("/")[1]} key={address} settings={portfolio.settings} today={today} onAdd={(bucket, prefill) => setForm({ bucket, holding: null, prefill })} />
              : view === "fit" ? <FitFinder settings={portfolio.settings} today={today} />
                : (
                  <>
                    {portfolio.holdings.length > 0 ? (
                      <>
                        <SummaryBar analysis={full} oldCount={oldCount} />
                        <Reminders holdings={portfolio.holdings} analysis={full} today={today} />
                        <WhatIf saved={portfolio.settings} trial={trial} onTry={setTrial} onSave={(s) => { p.updateSettings(s); setTrial(null); }} />
                        <div className="grid items-start gap-6 lg:grid-cols-2"><RiskChecks analysis={full} /><MoneyRing analysis={full} /></div>
                        <CautionCards analysis={full} />
                        <div className="grid items-start gap-6 lg:grid-cols-2"><StressTest holdings={portfolio.holdings} analysis={full} today={today} /><Timeline holdings={portfolio.holdings} analysis={full} today={today} /></div>
                        <ComparisonTable analysis={full} />
                      </>
                    ) : (
                      <Card className="py-10 text-center sm:py-14">
                        <h2 className="text-2xl font-semibold">Start with one thing you own</h2>
                        <p className="mx-auto mt-2 max-w-prose text-muted-foreground">A deposit, a fund or a policy is enough to see what tax and inflation leave you.</p>
                        <div className="mt-6 flex flex-wrap justify-center gap-3"><Button onClick={() => setGuided(true)}>{t("Add a holding")}</Button><Button variant="outline" onClick={p.loadSample}>{t("See a sample")}</Button></div>
                      </Card>
                    )}
                    <HoldingsManager
                      holdings={portfolio.holdings} analysis={full} prices={p.prices} settings={portfolio.settings} today={today}
                      onEdit={(bucket, holding) => setForm({ bucket, holding })} onRemove={p.removeHolding} onReplace={p.replaceHoldings} onSample={p.loadSample}
                    />
                  </>
                )}
        </main>
      )}
      {footer}

      {guided && (
        <GuidedStart
          today={today} holdings={portfolio.holdings} settings={portfolio.settings} prices={p.prices} onSave={p.saveHolding} onClose={() => setGuided(false)}
          onMore={() => { setGuided(false); setForm({ bucket: "insurance", holding: null }); }}
        />
      )}
      {form && (
        <HoldingForm {...form} today={today} holdings={portfolio.holdings} settings={portfolio.settings} prices={p.prices} onClose={() => setForm(null)} onSave={(h) => { p.saveHolding(h); if (form.prefill) setAdded("Added to My portfolio."); setForm(null); }} />
      )}
      {p.undo ? <Toast text={p.undo.message} onClose={p.dismissUndo} action={<Button variant="ghost" size="sm" className="font-semibold hover:bg-slate-700" onClick={p.applyUndo}>{t("Undo")}</Button>} />
        : added && <Toast text={added} onClose={() => setAdded(null)} />}

      {dialog === "settings" && <SettingsDialog settings={portfolio.settings} onClose={() => setDialog(null)} onSave={(s) => { p.updateSettings(s); setTrial(null); setDialog(null); }} />}
      <Dialog open={dialog === "words"} onOpenChange={(o) => !o && setDialog(null)} title="Money words" description="Dotted words anywhere on the site open the same meanings.">
        <dl className="divide-y">{Object.entries(GLOSSARY).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => <div key={k} className="py-2.5"><dt className="font-semibold">{k}</dt><dd className="text-sm text-muted-foreground">{v}</dd></div>)}</dl>
      </Dialog>
      <Dialog open={dialog === "privacy"} onOpenChange={(o) => !o && setDialog(null)} title={t("Privacy")}>
        <ul className="list-disc space-y-3 pl-5 marker:text-slate-400">
          <li>No login. ArthaGuard never asks for a PAN, phone number or account number, and refuses names that look like one.</li>
          <li>Your holdings are stored in this browser. Clearing site data deletes them.</li>
          <li>All calculations run in this browser. The site has no server that could receive your holdings.</li>
          <li>To get prices, this browser asks CoinGecko for your token names and mfapi.in for your AMFI fund codes and any fund you search for. Everyone's browser also asks for Bitcoin, Ethereum, gold (<a className="underline" href="https://xaus.com" target="_blank" rel="noreferrer">xaus.com</a>) and the dollar rate (frankfurter.dev). Amounts are never sent. Like any website, those services see your IP address.</li>
          <li>Hide amounts replaces your rupee values with dots, for use in public. A report saved while it is on hides them too.</li>
        </ul>
      </Dialog>
      {report && <Report analysis={full} settings={trial ?? portfolio.settings} today={today} sample={sample} onDone={() => setReport(false)} />}
    </>
  );
}

const Toast = ({ text, action, onClose }: { text: string; action?: React.ReactNode; onClose(): void }) => (
  <div role="status" className="settle fixed inset-x-4 bottom-32 z-30 mx-auto flex max-w-md items-center gap-2 rounded-xl bg-primary py-2 pl-4 pr-2 text-primary-foreground shadow-lift sm:bottom-14">
    <span className="min-w-0 flex-1 break-words">{text}</span>{action}
    <Button variant="ghost" size="sm" className="hover:bg-slate-700" onClick={onClose}>Dismiss</Button>
  </div>
);
