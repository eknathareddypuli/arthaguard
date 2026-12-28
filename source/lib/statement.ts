/**
 * Reads a detailed CAMS or KFintech consolidated account statement (CAS) in the browser.
 * Only scheme names, ISINs, dates, amounts and units are taken. The holder's name, PAN, folio, email,
 * phone and address are never copied out of the page text.
 */
import { categoryOf, searchFunds, type FundHit } from "./marketData";
import { ownerOf } from "./mathEngine";
import { navUrl } from "./prices";
import { addDays } from "./dates";
import type { Holding, IsoDate, MutualFundHolding, Owner } from "./types";

/* ---------- text with positions ---------- */

export interface Piece { text: string; x: number; x2: number; y: number }
/** Pieces on one height make a line, top to bottom. Parts printed a little higher or lower still join. */
export function toLines(pieces: readonly Piece[]): string[] {
  const rows: { y: number; parts: Piece[] }[] = [];
  for (const p of [...pieces].sort((a, b) => b.y - a.y)) {
    if (!p.text.trim()) continue;
    const row = rows[rows.length - 1];
    if (row && row.y - p.y <= 3) row.parts.push(p);
    else rows.push({ y: p.y, parts: [p] });
  }
  return rows.map((r) => {
    let out = "";
    let end = -Infinity;
    for (const p of r.parts.sort((a, b) => a.x - b.x)) { out += (out && p.x - end > 1 ? " " : "") + p.text; end = p.x2; }
    return out.replace(/\s+/g, " ").trim();
  });
}

export class StatementError extends Error { constructor(readonly code: "password" | "wrong-password" | "summary" | "demat" | "other" | "reader", message: string) { super(message); } }

interface PdfItem { str?: string; transform?: number[]; width?: number }
interface PdfJs {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(o: object): { promise: Promise<{ numPages: number; getPage(n: number): Promise<{ getTextContent(): Promise<{ items: PdfItem[] }> }> }>; destroy(): Promise<void> };
}
/** The PDF reader is a separate file on this site, loaded only when somebody opens a statement. */
async function loadPdfJs(): Promise<PdfJs> {
  const at = (f: string) => new URL(f, document.baseURI).href;
  try {
    const lib = (await import(/* webpackIgnore: true */ at("pdf/pdf.js"))) as PdfJs;
    lib.GlobalWorkerOptions.workerSrc = at("pdf/pdf.worker.js");
    return lib;
  } catch { throw new StatementError("reader", "The PDF reader could not be loaded. Check the connection and try again."); }
}

export async function pdfLines(data: ArrayBuffer, password: string, lib?: PdfJs): Promise<string[]> {
  const pdf = lib ?? (await loadPdfJs());
  // pdf.js takes the buffer over, so it gets a copy and a second password can be tried.
  const task = pdf.getDocument({ data: new Uint8Array(data.slice(0)), password: password || undefined, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  try {
    const doc = await task.promise;
    if (doc.numPages > 400) throw new StatementError("other", "This file has more than 400 pages. Ask for a statement of one family member at a time.");
    const lines: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      // Text printed sideways is a watermark.
      lines.push(...toLines(items.flatMap((i) => (i.str && i.transform && Math.abs(i.transform[1]) < 0.01 ? [{ text: i.str, x: i.transform[4], x2: i.transform[4] + (i.width ?? 0), y: i.transform[5] }] : []))));
    }
    return lines;
  } catch (e) {
    if (e instanceof StatementError) throw e;
    const { name, code } = e as { name?: string; code?: number };
    if (name === "PasswordException") throw code === 2 ? new StatementError("wrong-password", "That password did not open the file. It is the one you chose when you asked for the statement.") : new StatementError("password", "This file needs its password.");
    throw new StatementError("other", "This PDF could not be read.");
  } finally { await task.destroy().catch(() => {}); }
}

/* ---------- the statement ---------- */

export interface Lot { date: IsoDate; units: number; cost: number }
export interface StatementFund { name: string; isin: string | null; lots: Lot[]; units: number; cost: number; nav: number | null; navOn: IsoDate | null; value: number | null; /** Things the visitor should look at. */ notes: string[] }
export interface Statement { from: IsoDate | null; to: IsoDate | null; funds: StatementFund[]; /** Schemes whose rows did not add up, and were left out. */ failed: string[]; closed: number }

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const isoOf = (s: string): IsoDate | null => { const m = /(\d{1,2})[-\s]*([A-Za-z]{3})[-\s]*(\d{4})/.exec(s); const i = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1; return m && i >= 0 ? `${m[3]}-${String(i + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null; };
const num = (s: string) => { const n = Number(s.replace(/[(),\s-]/g, "")); return /^\s*[(-]/.test(s) ? -n : n; };

const ISIN = /\bINF[0-9A-Z]{8}\d\b/;
const NUMBER = String.raw`\(?-?[\d,]*\d(?:\.\d+)?\)?`;
const TAIL4 = new RegExp(`^(.*?)\\s(${NUMBER})\\s(${NUMBER})\\s(${NUMBER})\\s(${NUMBER})$`);
const TAIL2 = new RegExp(`^(.*?)\\s(${NUMBER})\\s(${NUMBER})$`);
const DATED = /^(\d{1,2}[-\s]?[A-Za-z]{3}[-\s]?\d{4})\s+(.*)$/;
const SCHEME = /^(?=[A-Z0-9 ]{0,40}[A-Z])[A-Z0-9]+(?: [A-Z0-9]+)*-(?=\S)/i;
const NAME_END = /\(\s*Advisor\s*:|Registrar\s*:?|Nominee\s+\d|\bARN-?\d+|\bINA\d+|\b(?:CAMS|KFINTECH|KFIN|KARVY)\b/i;
const CLOSE = 0.0051;

function schemeName(buffer: readonly string[]): { name: string; isin: string | null } | null {
  const isScheme = (l: string) => SCHEME.test(l) && !/^ARN-/i.test(l);
  // A line that names a fund wins, so a holder's hyphenated name is never taken for one.
  const sure = buffer.findIndex((l) => isScheme(l) && /fund|plan|scheme|fof|etf/i.test(l));
  const at = sure >= 0 ? sure : buffer.findIndex(isScheme);
  if (at < 0) return null;
  const all = buffer.slice(at).join(" ");
  if (!/Registrar|ISIN/i.test(all)) return null;
  const text = all.replace(SCHEME, "").replace(/[-\s]*\(\s*Advisor\s*:\s*[^)]*\)/gi, "").replace(/[-\s]*ISIN\s*:\s*(?:INF[A-Z0-9]*)?/gi, "");
  const cut = NAME_END.exec(text);
  const name = (cut ? text.slice(0, cut.index) : text).replace(/\((?:formerly|erstwhile|earlier)[^)]*\)?/gi, " ").replace(/\((?:non[- ]?demat|demat)\)/gi, " ").replace(/\s+/g, " ").replace(/[\s\-(]+$/, "").trim();
  return { name: name.slice(0, 120), isin: ISIN.exec(all)?.[0] ?? null };
}

interface Row { date: IsoDate; amount: number; units: number; balance: number; undo: boolean }
/** The running balance is printed on every row, so it settles the sign and proves that nothing was missed. */
function rowOf(line: string, before: number): Row | null | "bad" {
  const d = DATED.exec(line);
  const date = d && isoOf(d[1]);
  if (!d || !date) return null;
  const ok = (units: number, balance: number) => (Math.abs(before + units - balance) <= CLOSE ? units : Math.abs(before - units - balance) <= CLOSE ? -units : null);
  const undo = /revers|reject|bounce|dishono|cancel/i.test(d[2]);
  const four = TAIL4.exec(` ${d[2]}`);
  if (four) {
    const [amount, units, , balance] = four.slice(2).map(num);
    const signed = ok(units, balance);
    return signed === null ? "bad" : { date, amount: Math.abs(amount), units: signed, balance, undo };
  }
  // Bonus and merger rows have units but no price.
  const two = TAIL2.exec(` ${d[2]}`);
  if (two) { const [units, balance] = [num(two[2]), num(two[3])]; const signed = ok(units, balance); if (signed !== null && units !== 0 && /\.\d{3}/.test(two[3])) return { date, amount: 0, units: signed, balance, undo }; }
  return null;
}

/** Oldest units leave first, as the tax rules say. */
function sellFirst(lots: Lot[], units: number) {
  let left = units;
  while (left > 1e-6 && lots.length) {
    const l = lots[0];
    if (l.units <= left + 1e-6) { left -= l.units; lots.shift(); }
    else { lots[0] = { ...l, cost: l.cost * (1 - left / l.units), units: l.units - left }; left = 0; }
  }
}
const round = (n: number, d: number) => Number(n.toFixed(d));

interface Reading { name: string; isin: string | null; open: number; balance: number; lots: Lot[]; bad: boolean }
export function parseStatement(lines: readonly string[]): Statement {
  const all = lines.join("\n");
  const opening = /Opening\s+Unit\s+Balance/i;
  if (!opening.test(all)) {
    if (/NSDL|National Securities Depository|CDSL|Central Depository/i.test(all)) throw new StatementError("demat", "This is a depository (NSDL or CDSL) statement. It has no purchase dates, so use the detailed statement from CAMS or KFintech.");
    if (/Consolidated\s+Account|Mutual\s+Fund|Folio/i.test(all)) throw new StatementError("summary", "This is a summary statement, which has no purchase dates. Ask for the Detailed one, from the day you first invested.");
    throw new StatementError("other", all.trim() ? "This does not look like a CAMS or KFintech fund statement." : "This PDF holds pictures, not text, so it cannot be read. Use the file the registrar emailed you.");
  }
  const period = /(\d{2}-[A-Za-z]{3}-\d{4})\s+To\s+(\d{2}-[A-Za-z]{3}-\d{4})/i.exec(all);
  const out: Statement = { from: period && isoOf(period[1]), to: period && isoOf(period[2]), funds: [], failed: [], closed: 0 };
  const found: StatementFund[] = [];
  let buffer: string[] = [];
  let cur = null as Reading | null;
  let first = null as IsoDate | null;
  /** The closing line and the figures beside it can wrap over a few lines. */
  let foot = null as { fund: Reading; text: string; closing: number; left: number } | null;

  const finish = () => {
    if (!foot) return;
    const { fund, text, closing } = foot;
    foot = null;
    const nav = /NAV\s+on\s+(\d{2}-[A-Za-z]{3}-\d{4})\s*:\s*INR\s*([\d,.]+)/i.exec(text);
    const value = /(?:Valuation|Market\s+Value)\s+on\s+\d{2}-[A-Za-z]{3}-\d{4}\s*:\s*INR\s*([\d,.]+)/i.exec(text);
    const stated = /Total\s+Cost\s+Value\s*:?\s*(?:INR\s*)?([\d,.]+)/i.exec(text);
    if (fund.bad || Math.abs(fund.balance - closing) > CLOSE) { out.failed.push(fund.name); return; }
    if (closing < 0.001) { out.closed++; return; }
    const notes: string[] = [];
    if (fund.open > 0) {
      const known = fund.lots.reduce((s, l) => s + (l.cost < 0 ? 0 : l.cost), 0);
      const early = fund.lots.find((l) => l.cost < 0);
      if (early) {
        early.cost = Math.max(0, round((stated ? num(stated[1]) : 0) - known, 2));
        notes.push(early.cost > 0 ? "Some units were bought before this statement starts, so their date is not known. The statement's first day is used." : "Some units were bought before this statement starts, and it does not give their cost. Ask for one from the day you first invested.");
      }
    }
    const lots = fund.lots.map((l) => ({ date: l.date, units: round(l.units, 4), cost: round(Math.max(0, l.cost), 2) }));
    found.push({ name: fund.name, isin: fund.isin, lots, units: closing, cost: round(lots.reduce((s, l) => s + l.cost, 0), 2), nav: nav ? num(nav[2]) : null, navOn: nav && isoOf(nav[1]), value: value ? num(value[1]) : null, notes });
  };

  for (const line of lines) {
    if (foot) { if (foot.left > 0 && !opening.test(line) && !/^Folio\s+No/i.test(line) && !SCHEME.test(line)) { foot.text += ` ${line}`; foot.left--; } else finish(); }
    if (/^Folio\s+No/i.test(line)) { buffer = []; continue; }
    const open = /Opening\s+Unit\s+Balance\s*:?\s*([\d,.]+)/i.exec(line);
    if (open) {
      const head = schemeName(buffer);
      const balance = num(open[1]);
      buffer = [];
      if (!head || !head.name) { out.failed.push("A scheme whose name could not be read"); cur = null; continue; }
      // cost -1 marks units from before the statement; their cost is worked out at the closing line.
      cur = { ...head, open: balance, balance, bad: false, lots: balance > 0 ? [{ date: out.from ?? "1900-01-01", units: balance, cost: -1 }] : [] };
      continue;
    }
    const close = /Closing\s+Unit\s+Balance\s*:?\s*([\d,.]+)/i.exec(line);
    if (close && cur) { foot = { fund: cur, text: line, closing: num(close[1]), left: 3 }; cur = null; buffer = []; continue; }
    if (!cur) { buffer.push(line); continue; }
    const row = rowOf(line, cur.balance);
    if (row === "bad") { cur.bad = true; continue; }
    if (!row) continue;
    first = !first || row.date < first ? row.date : first;
    if (row.units > 0) cur.lots.push({ date: row.date, units: row.units, cost: row.amount });
    else {
      // A bounced payment cancels the purchase it belongs to. It is not a sale.
      const same = row.undo ? cur.lots.findLastIndex((l) => l.cost >= 0 && Math.abs(l.units + row.units) < 0.001) : -1;
      if (same >= 0) cur.lots.splice(same, 1); else sellFirst(cur.lots, -row.units);
    }
    cur.balance = row.balance;
  }
  finish();

  // One fund held in two folios becomes one entry. Units were already matched folio by folio.
  for (const f of found) {
    if (f.lots.some((l) => l.date === "1900-01-01")) for (const l of f.lots) if (l.date === "1900-01-01") l.date = first ?? out.to ?? "2000-01-01";
    const same = out.funds.find((x) => (f.isin && x.isin === f.isin) || (!f.isin && x.name === f.name));
    if (!same) { out.funds.push(f); continue; }
    same.lots = [...same.lots, ...f.lots].sort((a, b) => (a.date < b.date ? -1 : 1));
    same.units = round(same.units + f.units, 4);
    same.cost = round(same.cost + f.cost, 2);
    same.value = same.value !== null && f.value !== null ? round(same.value + f.value, 2) : null;
    same.notes = [...new Set([...same.notes, ...f.notes])];
  }
  return out;
}

/* ---------- finding the fund's code ---------- */

export interface Matched { code: string; category: string; name: string }
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Searches by name, then accepts only a fund whose ISIN is the same as the one on the statement. */
export async function matchFund(f: Pick<StatementFund, "name" | "isin">, to: IsoDate, search: (q: string) => Promise<FundHit[]> = searchFunds): Promise<Matched | null> {
  if (!f.isin) return null;
  const base = f.name.split(/\s-\s|\s-|-\s/)[0].replace(/\b(direct|regular|plan|growth|option)\b.*$/i, "").trim() || f.name;
  const plan = /direct/i.test(f.name) ? "direct" : "regular";
  const want = new Set(plain(f.name).split(" "));
  const tried = new Set<number>();
  for (const q of [`${base} ${plan}`, base, base.split(" ").slice(0, 3).join(" ")]) {
    const hits = (await search(q).catch(() => [])).filter((h) => !tried.has(h.schemeCode));
    const near = (h: FundHit) => { const w = plain(h.schemeName).split(" "); return w.filter((x) => want.has(x)).length * 2 - w.length; };
    for (const h of hits.sort((a, b) => near(b) - near(a)).slice(0, 6)) {
      tried.add(h.schemeCode);
      try {
        const res = await fetch(navUrl(String(h.schemeCode), addDays(to, -12), to), { signal: AbortSignal.timeout(12_000), referrerPolicy: "no-referrer" });
        const { meta } = (await res.json()) as { meta?: { isin_growth?: string | null; isin_div_reinvestment?: string | null; scheme_category?: string } };
        if (meta && (meta.isin_growth === f.isin || meta.isin_div_reinvestment === f.isin)) return { code: String(h.schemeCode), category: meta.scheme_category ?? "", name: h.schemeName };
      } catch { /* try the next one */ }
    }
  }
  return null;
}

export function toHolding(f: StatementFund, m: Matched | null, owner: Owner, to: IsoDate, id: string): MutualFundHolding {
  const name = m?.name ?? f.name;
  return {
    id, bucket: "mutualFund", schemeName: name.slice(0, 120), amfiCode: m?.code ?? null, category: categoryOf(m?.category ?? "", name).category,
    invested: f.cost || f.value || f.units, currentValue: f.value ?? round(f.units * (f.nav ?? 1), 2), units: f.units,
    purchaseDate: f.lots.reduce((d, l) => (l.date < d ? l.date : d), to), lots: f.lots, ...(owner === "Self" ? {} : { owner }),
  };
}

/** A fund already listed takes the statement's figures and keeps its id and category. */
export function mergeFunds(existing: readonly Holding[], incoming: readonly MutualFundHolding[]): { holdings: Holding[]; added: number; updated: number } {
  let updated = 0;
  let added = 0;
  const holdings: Holding[] = [...existing];
  for (const f of incoming) {
    const same = (h: Holding): h is MutualFundHolding => h.bucket === "mutualFund" && ownerOf(h) === ownerOf(f) && (f.amfiCode && h.amfiCode ? h.amfiCode === f.amfiCode : plain(h.schemeName) === plain(f.schemeName));
    const old = holdings.filter(same);
    if (!old.length) { holdings.push(f); added++; continue; }
    // Several entries for one fund, such as separate SIPs, become the statement's single one.
    updated++;
    const at = holdings.indexOf(old[0]);
    holdings[at] = { ...f, id: old[0].id, category: old[0].category };
    for (const x of old.slice(1)) holdings.splice(holdings.indexOf(x), 1);
  }
  return { holdings, added, updated };
}

export interface FundMatch { id: string; name: string; state: "new" | "same" | "different"; units: [number | null, number] | null; paid: [number, number] | null }
/** The statement against what was already listed, before anything changes. */
export function compareFunds(existing: readonly Holding[], incoming: readonly MutualFundHolding[]): { rows: FundMatch[]; missing: string[] } {
  const mine = existing.filter((h): h is MutualFundHolding => h.bucket === "mutualFund" && !h.id.startsWith("s-"));
  const seen = new Set<string>();
  const near = (a: number, b: number, slack: number) => Math.abs(a - b) <= Math.max(slack, Math.abs(b) * 0.002);
  const rows = incoming.map((f): FundMatch => {
    const old = mine.filter((h) => ownerOf(h) === ownerOf(f) && (f.amfiCode && h.amfiCode ? h.amfiCode === f.amfiCode : plain(h.schemeName) === plain(f.schemeName)));
    old.forEach((h) => seen.add(h.id));
    if (!old.length) return { id: f.id, name: f.schemeName, state: "new", units: null, paid: null };
    const units = old.some((h) => h.units === null) ? null : old.reduce((s, h) => s + h.units!, 0);
    const paid = old.reduce((s, h) => s + h.invested, 0);
    const [u, p] = [units === null || near(units, f.units ?? 0, 0.01), near(paid, f.invested, 1)];
    return { id: f.id, name: f.schemeName, state: u && p ? "same" : "different", units: u ? null : [units, f.units ?? 0], paid: p ? null : [paid, f.invested] };
  });
  const owner = incoming[0] ? ownerOf(incoming[0]) : null;
  return { rows, missing: mine.filter((h) => ownerOf(h) === owner && !seen.has(h.id)).map((h) => h.schemeName) };
}
