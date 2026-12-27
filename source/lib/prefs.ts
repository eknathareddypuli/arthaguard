/** Theme, language and private mode. Kept outside React so formatters and the first paint can read them. */
import { useSyncExternalStore } from "react";

export const THEMES = ["auto", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const LANGS = { en: "English", hi: "हिन्दी", te: "తెలుగు", kn: "ಕನ್ನಡ", ta: "தமிழ்", ml: "മലയാളം" } as const;
export type Lang = keyof typeof LANGS;

export interface Prefs { theme: Theme; lang: Lang; private: boolean }
const DEFAULTS: Prefs = { theme: "auto", lang: "en", private: false };
export const PREFS_KEY = "arthaguard:prefs:v1";

let prefs: Prefs = DEFAULTS;
const listeners = new Set<() => void>();
export const getPrefs = () => prefs;

const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");
export function applyPrefs() {
  const root = document.documentElement;
  root.dataset.theme = prefs.theme === "auto" ? (darkQuery().matches ? "dark" : "light") : prefs.theme;
  root.lang = prefs.lang === "en" ? "en-IN" : prefs.lang;
  root.toggleAttribute("data-private", prefs.private);
}

export function setPrefs(change: Partial<Prefs>) {
  prefs = { ...prefs, ...change };
  try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* lasts for this visit only */ }
  applyPrefs();
  listeners.forEach((l) => l());
}

/** Call once in the browser, before the first render. */
export function initPrefs() {
  try {
    const p = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "{}") as Partial<Prefs>;
    prefs = {
      theme: THEMES.includes(p.theme as Theme) ? (p.theme as Theme) : "auto",
      lang: p.lang && Object.hasOwn(LANGS, p.lang) ? p.lang : "en",
      private: p.private === true,
    };
  } catch { prefs = DEFAULTS; }
  applyPrefs();
  darkQuery().addEventListener("change", applyPrefs);
}

export const usePrefs = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, getPrefs, () => DEFAULTS);
