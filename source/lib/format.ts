import { getPrefs } from "./prefs";

const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const HIDDEN = "₹•••••";

/** For prices anyone can look up. Private mode does not hide these. */
export const formatPrice = (n: number) => (n >= 100 ? inr0.format(Math.round(n)) : `₹${n.toPrecision(3)}`);

/** Whole rupees for example figures, which private mode has no reason to hide. */
export const exampleInr = (n: number) => inr0.format(Math.round(n) || 0);

/** The visitor's own amounts. Private mode replaces them with dots, so they are not in the page at all. */
export const formatInr = (n: number) => (getPrefs().private ? HIDDEN : inr0.format(Math.round(n) || 0));

/** ₹37.94 L / ₹1.20 Cr for tight spaces. */
export const formatInrShort = (n: number) => (getPrefs().private ? HIDDEN : shortInr(n));

export function shortInr(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}₹${(abs / 1e12).toFixed(2)} lakh Cr`;
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  return inr0.format(Math.round(n) || 0);
}

export function formatPct(n: number, digits = 1, signed = false): string {
  const fixed = n.toFixed(digits);
  const clean = Number(fixed) === 0 ? (0).toFixed(digits) : fixed;
  return `${signed && Number(clean) > 0 ? "+" : ""}${clean}%`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}
