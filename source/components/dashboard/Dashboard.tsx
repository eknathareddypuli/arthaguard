"use client";
import { CalendarCheck, ChartNoAxesGantt, Compass, Flag, Wrench, WalletCards } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { useInstall } from "@/hooks/useInstall";
import { usePortfolio, type PriceStatus } from "@/hooks/usePortfolio";
import { holdingTag, isOld } from "@/lib/freshness";
import { GLOSSARY } from "@/lib/glossary";
import { t } from "@/lib/i18n";
import { waysToImprove } from "@/lib/improve";
import { analyzePortfolio, ownerOf } from "@/lib/mathEngine";
import { backupDue, loanBalance } from "@/lib/money";
import { monthName, monthOf } from "@/lib/rhythm";
import { usePrefs } from "@/lib/prefs";
import { isSample } from "@/lib/samplePortfolio";
import { OWNERS, type BucketId, type Holding, type Owner, type PriceBook, type Settings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CautionCards } from "./CautionCards";
import { MoneyRing } from "./Charts";
import { Calc, CALCS } from "./Calc";
import { Compare } from "./Compare";
import { ComparisonTable } from "./ComparisonTable";
import { Explore } from "./Explore";
import { Reminders } from "./Cautions";
import { FitFinder } from "./FitFinder";
import { GuidedStart } from "./GuidedStart";
import { Header, type DialogName } from "./Header";
import { HoldingForm, type Prefill } from "./HoldingForm";
import { HoldingsManager } from "./HoldingsManager";
import { BackupNotice, CalendarButton, saveBackup, ThenAndNow } from "./Keep";
import { MarketStrip } from "./MarketStrip";
import { Plan } from "./Plan";
import { DailyIdea, Month, Signed, Year } from "./Month";
import { PrivacyPage } from "./PrivacyPage";
import { Report } from "./Report";
import { RedFlags } from "./RedFlags";
import { RiskChecks } from "./RiskChecks";
import { SettingsDialog } from "./SettingsDialog";
import { ShareMix } from "./ShareMix";
import { StressTest, Timeline } from "./Stories";
import { SummaryBar, WhatIf } from "./SummaryBar";
import { SaleForm, Sold } from "./Sold";
import { Afford, BudgetDay, ReturnHelper, Tools } from "./Tools";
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
const VIEWS = [["portfolio", "My portfolio", WalletCards], ["month", "This month", CalendarCheck], ["plan", "Plan", ChartNoAxesGantt], ["explore", "Explore", Compass], ["tools", "Tools", Wrench]] as const;
/** Pages that are opened from another one. The second part is the menu entry they belong to. */
const INNER = { calc: ["Calculator", "tools"], sold: ["What I sold", "tools"], flags: ["Red flags", "portfolio"], compare: ["Compare", "tools"], fit: ["Find what fits", "tools"], afford: ["Can I afford this?", "tools"], budget: ["Budget Day", "tools"], return: ["Return Filing Helper", "tools"], year: ["Year in Money", "month"] } as const;
type Inner = keyof typeof INNER;
type View = (typeof VIEWS)[number][0] | "welcome" | "privacy" | Inner;
const viewFromHash = (): View | null => (hashNow() === "#welcome" ? "welcome" : hashNow() === "#privacy" ? "privacy" : hashNow().slice(1) in INNER ? (hashNow().slice(1) as Inner) : VIEWS.find(([v]) => `#${v}` === hashNow())?.[0] ?? null);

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
  const [selling, setSelling] = useState<string | null>(null);
  const [trial, setTrial] = useState<Settings | null>(null);
  const [report, setReport] = useState(false);
  const [who, setWho] = useState<Owner | null>(null);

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
  const menu = view in INNER ? INNER[view as Inner][1] : view;
  const footer = (
    <div className="sticky bottom-0 z-20 border-t bg-card">
      {view !== "welcome" && (
        <nav aria-label="Main" className="grid grid-cols-5 border-b sm:hidden">
          {VIEWS.map(([v, label, Icon]) => (
            <a key={v} href={`#${v}`} aria-current={menu === v ? "page" : undefined} className={cn("relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-center text-[11px] leading-tight text-muted-foreground -outline-offset-2", menu === v && "font-semibold text-foreground")}>
              {menu === v && <span aria-hidden className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-primary" />}
              <Icon aria-hidden className="size-5" />{t(label)}
            </a>
          ))}
        </nav>
      )}
      <footer className="px-4 py-2 text-center text-xs leading-snug text-muted-foreground">{t("Educational analytics only. Not a SEBI-registered Investment Adviser. Crypto assets are unregulated and subject to 30% VDA tax.")} <a href="#privacy" aria-current={view === "privacy" ? "page" : undefined} className="inline-block font-semibold text-foreground underline underline-offset-2">{t("Privacy")}</a></footer>
    </div>
  );
  const ready = p.portfolio !== null && analysis !== null && p.today !== null;

  if (!ready) {
    return <><div className="h-[65px] border-b bg-card" /><main role="status" aria-label="Loading your portfolio" className="flex-1" />{footer}</>;
  }
  const portfolio = p.portfolio!;
  const today = p.today!;
  const full = analysis!;
  // Family view: one person's holdings and loans, or everyone's.
  const family = OWNERS.filter((o) => portfolio.holdings.some((h) => ownerOf(h) === o) || portfolio.loans?.some((l) => ownerOf(l) === o));
  const person = who && family.length > 1 && family.includes(who) ? who : null;
  const mine = <T extends { owner?: Owner }>(xs: readonly T[]) => (person ? xs.filter((x) => ownerOf(x) === person) : [...xs]);
  const holdings = mine(portfolio.holdings);
  const shown = person ? analyzePortfolio({ ...portfolio, settings: trial ?? portfolio.settings, holdings }, p.prices, today) : full;
  const owed = mine(portfolio.loans ?? []).reduce((s, l) => s + loanBalance(l, today), 0);
  const newNote = portfolio.noteSeen !== monthOf(today) && (portfolio.history ?? []).some((s) => s.month < monthOf(today));
  const due = p.firstVisit ? null : backupDue(portfolio, today);
  const backup = () => { saveBackup(portfolio, today); p.backedUp(); };
  const byId = new Map(full.holdings.map((v) => [v.id, v]));
  const oldCount = holdings.filter((h) => { const v = byId.get(h.id); return v && holdingTag(h, v, p.prices).old; }).length;

  return (
    <>
      <Header
        night={view === "welcome"} status={view === "welcome" ? null : priceText(p.prices, p.priceStatus)} busy={p.priceStatus === "loading"} onRefresh={() => void p.refreshPrices()}
        onDialog={setDialog} onReport={view !== "welcome" && view !== "privacy" && portfolio.holdings.length ? () => setReport(true) : null} onInstall={install}
      >
        {view !== "welcome" && (
          <nav aria-label="Main" className="mx-auto hidden max-w-7xl gap-1 px-4 sm:flex">
            {VIEWS.map(([v, label]) => (
              <a key={v} href={`#${v}`} aria-current={menu === v ? "page" : undefined} className={cn("whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-muted-foreground -outline-offset-2 transition-colors hover:text-foreground", menu === v && "border-primary font-semibold text-foreground")}>{t(label)}</a>
            ))}
          </nav>
        )}
      </Header>
      {view !== "welcome" && view !== "privacy" && <MarketStrip prices={p.prices} />}

      {view === "welcome" ? (
        <Home
          prices={p.prices} today={today} strip={<MarketStrip prices={p.prices} />}
          onOwn={startOwn}
          onSample={() => { if (p.firstVisit) p.keepSample(); else if (!sample) p.loadSample(); window.location.hash = "portfolio"; }}
        />
      ) : view === "privacy" ? <PrivacyPage key={address} deleted={address === "#privacy/deleted"} /> : (
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          <h1 className="sr-only">{view === "calc" ? CALCS[(address.split("/")[1] in CALCS ? address.split("/")[1] : "gap") as keyof typeof CALCS][0] : view in INNER ? INNER[view as Inner][0] : t(VIEWS.find(([v]) => v === view)![1])}</h1>
          {!p.saved && <p role="alert" className="rounded-lg bg-amber-100 px-4 py-3 text-amber-950">This browser is blocking storage, so changes will be lost when the page closes. Use Export to keep a copy.</p>}
          {sample && (
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-dashed border-amber-500 bg-amber-100 py-2.5 pl-5 pr-2.5 text-amber-950">
              <p className="font-medium">{t("You are viewing sample data")}</p>
              <Button size="sm" className="h-auto min-h-9 whitespace-normal py-1.5" onClick={startOwn}>{t("Use my own")}</Button>
            </div>
          )}
          {due && view !== "month" && <BackupNotice why={due} last={portfolio.exportedOn} onSave={backup} onLater={p.laterBackup} />}
          {view === "flags" ? <RedFlags portfolio={portfolio} analysis={full} prices={p.prices} today={today} onEdit={(h) => setForm({ bucket: h.bucket, holding: h })} onFix={p.setFix} />
            : view === "month" ? <Month portfolio={portfolio} analysis={full} prices={p.prices} today={today} sample={sample} onPatch={p.patch} onBackup={backup} onEdit={(h) => setForm({ bucket: h.bucket, holding: h })} onSeen={p.noteSeen} />
            : view === "year" ? <Year portfolio={portfolio} today={today} />
            : view === "tools" ? <Tools />
            : view === "calc" ? <Calc key={address} id={address.split("/")[1]} portfolio={portfolio} analysis={full} today={today} />
            : view === "sold" ? <Sold portfolio={portfolio} analysis={full} today={today} onPatch={p.patch} />
            : view === "afford" ? <Afford portfolio={portfolio} analysis={full} today={today} />
            : view === "budget" ? <BudgetDay portfolio={portfolio} analysis={full} today={today} />
            : view === "return" ? <ReturnHelper portfolio={portfolio} analysis={full} today={today} />
            : view === "plan" ? <Plan key={address} initial={address.split("/")[1]} part={address.split("/")[2]} tips={waysToImprove(portfolio, full, today)} portfolio={portfolio} analysis={full} today={today} onPatch={p.patch} /> : view === "compare" ? <Compare holdings={portfolio.holdings} analysis={full} settings={portfolio.settings} today={today} />
            : view === "explore" ? <Explore holdings={portfolio.holdings} analysis={full} initial={address.split("/")[1]} code={address.split("/")[2]} key={address} settings={portfolio.settings} today={today} onAdd={(bucket, prefill) => setForm({ bucket, holding: null, prefill })} />
              : view === "fit" ? <FitFinder settings={portfolio.settings} today={today} />
                : (
                  <>
                    {portfolio.holdings.length > 0 ? (
                      <>
                        {family.length > 1 && (
                          <fieldset className="flex flex-wrap items-center gap-2">
                            <legend className="sr-only">Whose money</legend>
                            {[null, ...family].map((o) => (
                              <label key={o ?? "all"} className={cn("cursor-pointer rounded-full border bg-card px-3.5 py-1.5 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring", person === o ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
                                <input type="radio" name="who" checked={person === o} onChange={() => setWho(o)} className="sr-only" />{o === null ? "Family" : o === "Self" ? "Mine" : o}
                              </label>
                            ))}
                          </fieldset>
                        )}
                        {!person && !sample && (p.since || newNote) && (
                          <p className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
                            {p.since && <span className="num">Last here {p.since.ago}. {Math.abs(p.since.change) < 1 ? "No change since" : <><Signed n={p.since.change} /> since</>}{p.since.newFlags > 0 && <>, <a href="#flags" className="font-medium underline underline-offset-4">{p.since.newFlags} new caution{p.since.newFlags === 1 ? "" : "s"}</a></>}.</span>}
                            {newNote && <a href="#month" className="font-semibold underline decoration-slate-400 underline-offset-4">Your note for {monthName(monthOf(today))} is ready</a>}
                          </p>
                        )}
                        <SummaryBar analysis={shown} oldCount={oldCount} owed={owed} />
                        <Reminders holdings={holdings} analysis={shown} today={today} />
                        <DailyIdea portfolio={portfolio} today={today} />
                        <WhatIf saved={portfolio.settings} trial={trial} onTry={setTrial} onSave={(s) => { p.updateSettings(s); setTrial(null); }} />
                        <div className="grid items-start gap-6 lg:grid-cols-2"><RiskChecks analysis={shown} /><MoneyRing analysis={shown} /></div>
                        <CautionCards analysis={shown} />
                        <p className="-mt-2"><a href="#flags" className="inline-flex min-h-10 items-center gap-2 font-semibold underline decoration-slate-400 underline-offset-4"><Flag aria-hidden className="size-4" />See every red flag in one place</a></p>
                        <ShareMix holdings={holdings} analysis={shown} today={today} onPrices={(list) => p.patch({ holdings: portfolio.holdings.map((h) => list.find((x) => x.id === h.id) ?? h) }, `${list.length} share price${list.length === 1 ? "" : "s"} updated.`)} />
                        <div className="grid items-start gap-6 lg:grid-cols-2"><StressTest holdings={holdings} analysis={shown} today={today} /><Timeline holdings={holdings} analysis={shown} today={today} action={<CalendarButton holdings={holdings} analysis={shown} today={today} advance={Boolean(portfolio.advanceTax)} />} /></div>
                        <ComparisonTable analysis={shown} />
                        {!person && !sample && <ThenAndNow history={portfolio.history ?? []} sales={portfolio.sales} today={today} />}
                      </>
                    ) : (
                      <Card className="py-10 text-center sm:py-14">
                        <h2 className="text-2xl font-semibold">Start with one thing you own</h2>
                        <p className="mx-auto mt-2 max-w-prose text-muted-foreground">A deposit, a fund or a policy is enough to see what tax and inflation leave you.</p>
                        <div className="mt-6 flex flex-wrap justify-center gap-3"><Button onClick={() => setGuided(true)}>{t("Add a holding")}</Button><Button variant="outline" onClick={p.loadSample}>{t("See a sample")}</Button></div>
                      </Card>
                    )}
                    <HoldingsManager
                      holdings={holdings} all={portfolio.holdings} analysis={shown} prices={p.prices} settings={portfolio.settings} today={today}
                      tips={waysToImprove({ ...portfolio, settings: trial ?? portfolio.settings, holdings, loans: mine(portfolio.loans ?? []) }, shown, today)}
                      onEdit={(bucket, holding) => setForm({ bucket, holding })} onSell={setSelling} onRemove={p.removeHolding} onReplace={p.replaceHoldings} onSample={p.loadSample} onBackup={backup}
                      onRestore={(b) => p.replaceAll({ ...b, exportedOn: today, remindAfter: undefined }, "Backup restored.")}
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
      {selling && <SaleForm portfolio={portfolio} analysis={full} today={today} start={selling} onSave={p.patch} onClose={() => setSelling(null)} />}
      {p.undo ? <Toast text={p.undo.message} onClose={p.dismissUndo} action={<Button variant="ghost" size="sm" className="font-semibold hover:bg-slate-700" onClick={p.applyUndo}>{t("Undo")}</Button>} />
        : added && <Toast text={added} onClose={() => setAdded(null)} />}

      {dialog === "settings" && <SettingsDialog settings={portfolio.settings} family={family.filter((o) => o !== "Self")} onClose={() => setDialog(null)} onSave={(s) => { p.updateSettings(s); setTrial(null); setDialog(null); }} />}
      <Dialog open={dialog === "words"} onOpenChange={(o) => !o && setDialog(null)} title="Money words" description="Dotted words anywhere on the site open the same meanings.">
        <dl className="divide-y">{Object.entries(GLOSSARY).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => <div key={k} className="py-2.5"><dt className="font-semibold">{k}</dt><dd className="text-sm text-muted-foreground">{v}</dd></div>)}</dl>
      </Dialog>
      {report && <Report analysis={shown} owed={owed} settings={trial ?? portfolio.settings} today={today} sample={sample} onDone={() => setReport(false)} />}
    </>
  );
}

const Toast = ({ text, action, onClose }: { text: string; action?: React.ReactNode; onClose(): void }) => (
  <div role="status" className="settle fixed inset-x-4 bottom-32 z-30 mx-auto flex max-w-md items-center gap-2 rounded-xl bg-primary py-2 pl-4 pr-2 text-primary-foreground shadow-lift sm:bottom-14">
    <span className="min-w-0 flex-1 break-words">{text}</span>{action}
    <Button variant="ghost" size="sm" className="hover:bg-slate-700" onClick={onClose}>Dismiss</Button>
  </div>
);
