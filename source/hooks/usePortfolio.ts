"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { todayInIndia } from "@/lib/dates";
import { loanBalance, putOff, snapshotOf, withSnapshot } from "@/lib/money";
import { analyzePortfolio, priceKey } from "@/lib/mathEngine";
import { redFlags } from "@/lib/redFlags";
import { monthOf, sinceLastVisit } from "@/lib/rhythm";
import { createSamplePortfolio, fallbackPrices, isSample } from "@/lib/samplePortfolio";
import { getPrices } from "@/lib/prices";
import { localStore } from "@/lib/storage";
import type { FixState, Holding, Portfolio, PriceBook, Settings } from "@/lib/types";

const REFRESH_MS = 120_000;

export type PriceStatus = "loading" | "ready" | "error";

export function usePortfolio() {
  // Both stay null on the server and first paint, so stored data never causes a hydration mismatch.
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const [prices, setPrices] = useState<PriceBook>(fallbackPrices);
  const [priceStatus, setPriceStatus] = useState<PriceStatus>("loading");
  const [firstVisit, setFirstVisit] = useState(false);
  const [saved, setSaved] = useState(true);
  const [undo, setUndo] = useState<{ message: string; previous: Portfolio } | null>(null);
  const [since, setSince] = useState<ReturnType<typeof sinceLastVisit>>(null);
  const greeted = useRef(false);
  const request = useRef(0);

  useEffect(() => {
    const day = todayInIndia();
    void localStore.load().then((stored) => {
      setToday(day);
      setFirstVisit(stored === null);
      setPortfolio(stored ?? createSamplePortfolio(day));
    });
  }, []);

  const write = useCallback((next: Portfolio) => {
    setPortfolio(next);
    setFirstVisit(false);
    void localStore.save(next).then(setSaved);
  }, []);
  /** Quiet bookkeeping. It joins the newest state, so two of these in one moment cannot undo each other. */
  const merge = useCallback((part: Partial<Portfolio>) => setPortfolio((cur) => {
    if (!cur) return cur;
    const next = { ...cur, ...part };
    void localStore.save(next).then(setSaved);
    return next;
  }), []);
  /** A change the visitor made. The date tells the backup reminder that the last copy is out of date. */
  const commit = useCallback((next: Portfolio) => write({ ...next, changedOn: todayInIndia() }), [write]);

  const { symbols, schemes } = useMemo(() => {
    const hs = portfolio?.holdings ?? [];
    return {
      symbols: [...new Set(hs.flatMap((h) => (h.bucket === "crypto" ? [priceKey(h)] : [])))].sort().join(","),
      schemes: [...new Set(hs.flatMap((h) => (h.bucket === "mutualFund" && h.amfiCode && h.units ? [h.amfiCode] : [])))].sort().join(","),
    };
  }, [portfolio?.holdings]);

  const loaded = portfolio !== null;
  const refreshPrices = useCallback(async () => {
    const mine = ++request.current;
    setPriceStatus("loading");
    try {
      const book = await getPrices(symbols.split(",").filter(Boolean), schemes.split(",").filter(Boolean));
      if (mine !== request.current) return;
      setPrices(book);
      setPriceStatus("ready");
    } catch {
      if (mine === request.current) setPriceStatus("error");
    }
  }, [symbols, schemes]);

  useEffect(() => {
    if (!loaded) return;
    void refreshPrices();
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setToday(todayInIndia());
      void refreshPrices();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loaded, refreshPrices]);

  const analysis = useMemo(
    () => (portfolio && today ? analyzePortfolio(portfolio, prices, today) : null),
    [portfolio, prices, today],
  );

  // One quiet snapshot a month, once real prices are in. The sample is never recorded.
  useEffect(() => {
    if (!portfolio || !analysis || !today || priceStatus !== "ready" || !portfolio.holdings.length || isSample(portfolio)) return;
    const owed = (portfolio.loans ?? []).reduce((s, l) => s + loanBalance(l, today), 0);
    const flags = redFlags({ holdings: portfolio.holdings, loans: portfolio.loans ?? [], monthly: portfolio.monthlyExpenses, analysis, settings: portfolio.settings, prices, today }).filter((f) => f.severity !== "low").map((f) => f.id);
    const net = analysis.metrics.totalValueInr - owed;
    // Compared once, with real prices, before this visit takes the place of the last one.
    if (!greeted.current) { greeted.current = true; setSince(sinceLastVisit(portfolio, net, flags, today)); }
    const now = snapshotOf(analysis, owed, today, flags);
    const last = portfolio.history?.find((x) => x.month === now.month);
    if (last && last.on === now.on && Math.abs(last.value - now.value) < 1 && Math.abs(last.invested - now.invested) < 1 && Math.abs(last.owed - now.owed) < 1 && last.flags?.join() === flags.join() && portfolio.lastVisit?.on === today) return;
    merge({ history: withSnapshot(portfolio.history, now), lastVisit: { on: today, value: net, flags } });
  }, [portfolio, analysis, prices, today, priceStatus, merge]);

  const saveHolding = (typed: Holding) => {
    if (!portfolio || !today) return;
    const h = { ...typed, enteredOn: today };
    const exists = portfolio.holdings.some((x) => x.id === h.id);
    commit({ ...portfolio, holdings: exists ? portfolio.holdings.map((x) => (x.id === h.id ? h : x)) : [...portfolio.holdings, h] });
    setUndo(null);
  };
  const replaceHoldings = (holdings: Holding[], message: string) => {
    if (!portfolio) return;
    setUndo({ message, previous: portfolio });
    // The sample's loans and goals leave with its holdings.
    const clean = isSample(portfolio) && !holdings.some((h) => h.id.startsWith("s-"));
    const { monthlyExpenses: _spend, where: _where, sales: _sales, target: _target, ...rest } = portfolio;
    const own = <T extends { id: string }>(xs: readonly T[] | undefined) => (xs ?? []).filter((x) => !x.id.startsWith("s-"));
    commit(clean ? { ...rest, holdings, loans: own(portfolio.loans), goals: own(portfolio.goals) } : { ...portfolio, holdings });
  };
  const replaceAll = (next: Portfolio, message: string) => {
    if (!portfolio) return;
    setUndo({ message, previous: portfolio });
    write(next);
  };
  const patch = (part: Partial<Portfolio>, message?: string) => {
    if (!portfolio) return;
    setUndo(message ? { message, previous: portfolio } : null);
    commit({ ...portfolio, ...part });
  };
  const setFix = (id: string, state: FixState | null) => {
    if (!portfolio || !today) return;
    const { [id]: _old, ...rest } = portfolio.fixes ?? {};
    commit({ ...portfolio, fixes: state ? { ...rest, [id]: { state, on: today } } : rest });
  };
  const noteSeen = () => { if (portfolio && today && !isSample(portfolio) && portfolio.noteSeen !== monthOf(today)) merge({ noteSeen: monthOf(today) }); };
  const backedUp = () => portfolio && today && write({ ...portfolio, exportedOn: today, remindAfter: undefined });
  const laterBackup = () => portfolio && today && write({ ...portfolio, remindAfter: putOff(today) });
  const removeHolding = (id: string, name: string) =>
    portfolio && replaceHoldings(portfolio.holdings.filter((h) => h.id !== id), `Removed ${name}.`);
  const loadSample = () => today && portfolio && replaceAll({ ...createSamplePortfolio(today), settings: portfolio.settings, ...(portfolio.history ? { history: portfolio.history } : {}) }, "Loaded the sample portfolio.");
  const keepSample = () => portfolio && write(portfolio);
  const updateSettings = (settings: Settings) => portfolio && commit({ ...portfolio, settings });
  const applyUndo = () => {
    if (undo) write(undo.previous);
    setUndo(null);
  };

  return {
    portfolio, analysis, today, prices, priceStatus, saved, undo, firstVisit, keepSample,
    refreshPrices, saveHolding, removeHolding, replaceHoldings, loadSample, updateSettings, applyUndo, replaceAll, patch, setFix, noteSeen, since, backedUp, laterBackup,
    dismissUndo: () => setUndo(null),
  };
}
