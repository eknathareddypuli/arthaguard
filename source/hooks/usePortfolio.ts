"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { todayInIndia } from "@/lib/dates";
import { analyzePortfolio, priceKey } from "@/lib/mathEngine";
import { createSamplePortfolio, fallbackPrices } from "@/lib/samplePortfolio";
import { getPrices } from "@/lib/prices";
import { localStore } from "@/lib/storage";
import type { Holding, Portfolio, PriceBook, Settings } from "@/lib/types";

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
  const request = useRef(0);

  useEffect(() => {
    const day = todayInIndia();
    void localStore.load().then((stored) => {
      setToday(day);
      setFirstVisit(stored === null);
      setPortfolio(stored ?? createSamplePortfolio(day));
    });
  }, []);

  const commit = useCallback((next: Portfolio) => {
    setPortfolio(next);
    setFirstVisit(false);
    void localStore.save(next).then(setSaved);
  }, []);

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
    commit({ ...portfolio, holdings });
  };
  const removeHolding = (id: string, name: string) =>
    portfolio && replaceHoldings(portfolio.holdings.filter((h) => h.id !== id), `Removed ${name}.`);
  const loadSample = () => today && replaceHoldings(createSamplePortfolio(today).holdings, "Loaded the sample portfolio.");
  const keepSample = () => portfolio && commit(portfolio);
  const updateSettings = (settings: Settings) => portfolio && commit({ ...portfolio, settings });
  const applyUndo = () => {
    if (undo) commit(undo.previous);
    setUndo(null);
  };

  return {
    portfolio, analysis, today, prices, priceStatus, saved, undo, firstVisit, keepSample,
    refreshPrices, saveHolding, removeHolding, replaceHoldings, loadSample, updateSettings, applyUndo,
    dismissUndo: () => setUndo(null),
  };
}
