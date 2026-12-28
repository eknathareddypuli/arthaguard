/**
 * Reads a broker's holdings file (Excel or CSV) in the browser. Columns are found by name, so any broker
 * that lists a name, a quantity and an average price should work. Personal details above the table are ignored.
 */
import { parseCsv } from "./csv";
import { addMonths } from "./dates";
import { ownerOf } from "./mathEngine";
import { isShare, nameKey, type Share } from "./shares";
import type { Holding, IsoDate, OtherHolding, Owner, Sector } from "./types";

/* ---------- Excel, without a library ---------- */

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const MAX_PART = 20_000_000;
async function unzip(buf: ArrayBuffer): Promise<Map<string, () => Promise<string>>> {
  const v = new DataView(buf);
  const bytes = new Uint8Array(buf);
  let end = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66_000); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("not a zip");
  const files = new Map<string, () => Promise<string>>();
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0 && v.getUint32(at, true) === 0x02014b50; n--) {
    const [method, size, full] = [v.getUint16(at + 10, true), v.getUint32(at + 20, true), v.getUint32(at + 24, true)];
    const [nameLen, extra, comment, local] = [v.getUint16(at + 28, true), v.getUint16(at + 30, true), v.getUint16(at + 32, true), v.getUint32(at + 42, true)];
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    files.set(name, async () => {
      if (full > MAX_PART) throw new Error("too large");
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const raw = bytes.subarray(start, start + size);
      return new TextDecoder().decode(method === 0 ? raw : await inflate(raw));
    });
    at += 46 + nameLen + extra + comment;
  }
  return files;
}

const plain = (s: string) => s.replace(/&#(x?)([0-9a-f]+);/gi, (_, x: string, n: string) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const texts = (xml: string) => [...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => plain(m[1])).join("");
const colIndex = (ref: string) => [...ref.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export interface Sheet { name: string; rows: string[][] }
export async function readXlsx(buf: ArrayBuffer): Promise<Sheet[]> {
  const files = await unzip(buf);
  const get = async (n: string) => (await files.get(n)?.()) ?? "";
  const strings = [...(await get("xl/sharedStrings.xml")).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => texts(m[1]));
  const book = await get("xl/workbook.xml");
  const targets = new Map([...(await get("xl/_rels/workbook.xml.rels")).matchAll(/<Relationship\s([^>]*)>/g)].map((m) => [/\bId="([^"]*)"/.exec(m[1])?.[1], /\bTarget="([^"]*)"/.exec(m[1])?.[1]]));
  const out: Sheet[] = [];
  for (const m of book.matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)) {
    const target = targets.get(/r:id="([^"]*)"/.exec(m[1])?.[1]) ?? "";
    const xml = await get(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
    const rows = [...xml.matchAll(/<(?:\w+:)?row[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)].map((r) => {
      const cells: string[] = [];
      for (const c of (r[1] ?? "").matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const attr = c[1] ?? "";
        const type = /\bt="([^"]*)"/.exec(attr)?.[1];
        const value = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2] ?? "")?.[1] ?? "";
        const ref = /\br="([A-Z]+\d+)"/.exec(attr)?.[1];
        const i = ref ? colIndex(ref) : cells.length;
        if (i > 200) continue;
        while (cells.length < i) cells.push("");
        cells[i] = type === "s" ? strings[Number(value)] ?? "" : type === "inlineStr" ? texts(c[2] ?? "") : plain(value);
      }
      return cells;
    });
    out.push({ name: plain(/\bname="([^"]*)"/.exec(m[1])?.[1] ?? ""), rows });
  }
  return out;
}

/* ---------- finding the table ---------- */

const COLS = {
  name: [/^(stock|company|scrip|security|instrument)( name)?$/, /^(symbol|trading symbol|tradingsymbol)$/, /^name$/],
  quantity: [/^(quantity available|available quantity|total quantity|net quantity|holding quantity)$/, /^(quantity|qty|shares|units)$/],
  longQty: [/^(quantity long ?term|long ?term quantity|lt qty)$/],
  buy: [/^(average|avg)( buy| buying| purchase)?( price| cost)?$/, /^(buy average|buy avg|buy price|purchase price|cost price)$/],
  last: [/^(previous closing price|closing price|close price|last traded price|ltp|current price|market price|last price|cmp)$/],
  value: [/^(closing value|current value|cur val|market value|present value)$/],
  sector: [/^(sector|industry|sector name)$/],
  type: [/^(instrument type|asset type|type|segment)$/],
} as const;
type Col = keyof typeof COLS;
const tidy = (s: string | undefined) => (s ?? "").toLowerCase().replace(/\((rs|inr|₹)\.?\)|[₹.:*]/g, " ").replace(/[_\s]+/g, " ").trim();

function header(row: readonly string[]): Partial<Record<Col, number>> | null {
  const names = row.map(tidy);
  const found: Partial<Record<Col, number>> = {};
  for (const k of Object.keys(COLS) as Col[]) for (const re of COLS[k]) { const i = names.findIndex((n) => re.test(n)); if (i >= 0) { found[k] = i; break; } }
  return found.name !== undefined && found.quantity !== undefined && found.buy !== undefined ? found : null;
}

const num = (s: string | undefined) => { const t = (s ?? "").replace(/[₹,\s]/g, ""); return t === "" ? NaN : Number(t); };
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** "as on 27-12-2026", "as of 2026-12-27" or "as on 27 Dec 2026". */
export function dateIn(text: string, today: IsoDate): IsoDate | null {
  const s = /as (?:on|of|at)\D{0,3}(.{6,14})/i.exec(text)?.[1] ?? "";
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  const dmy = /(\d{1,2})[-/ .](\d{1,2}|[a-z]{3})[a-z]*[-/ .,]+(\d{4})/i.exec(s);
  const month = dmy ? (/\d/.test(dmy[2]) ? Number(dmy[2]) : MONTHS.indexOf(dmy[2].toLowerCase()) + 1) : 0;
  const d = iso ? iso[0] : dmy && month >= 1 && month <= 12 ? `${dmy[3]}-${String(month).padStart(2, "0")}-${dmy[1].padStart(2, "0")}` : null;
  return d && !Number.isNaN(Date.parse(d)) && d <= today && d > "2000-01-01" ? d : null;
}

const SECTOR_WORDS: [RegExp, Sector][] = [
  [/bank|financ|insur|nbfc|capital market/i, "Banks and finance"], [/\bit\b|software|technolog|computer/i, "IT and software"], [/oil|gas|power|energy|petro|utilit/i, "Oil, gas and power"],
  [/fmcg|consumer|food|beverage|personal|textile|paper/i, "Consumer goods"], [/health|pharma|hospital/i, "Healthcare"], [/auto/i, "Automobiles"], [/metal|mining|steel|cement/i, "Metals and mining"],
  [/realty|real estate|construct|infra|property/i, "Construction and property"], [/telecom|media|entertain|communicat/i, "Telecom and media"], [/chemical|fertili/i, "Chemicals"], [/industr|defen|engineer|capital goods|aero/i, "Industrials and defence"], [/service|retail|hotel|logistic|travel|transport/i, "Services and retail"],
];
export const sectorFrom = (text: string, name: string): Sector => (/\bETF\b|BEES\b|index fund/i.test(`${name} ${text}`) ? "ETF or index fund" : SECTOR_WORDS.find(([re]) => re.test(text))?.[1] ?? "Not set");

export interface BrokerRow { name: string; quantity: number; longQty: number | null; buyPrice: number; lastPrice: number; sector: Sector }
export interface BrokerFile { rows: BrokerRow[]; skipped: string[]; priceOn: IsoDate | null; hasLongQty: boolean }

/** Null when no table with a name, quantity and average price is found. */
export function brokerRows(sheets: readonly Sheet[], today: IsoDate): BrokerFile | null {
  // Zerodha repeats its equity rows on a "Combined" sheet, so only the first matching sheet is read.
  const order = [...sheets].sort((a, b) => Number(/mutual|combined/i.test(a.name)) - Number(/mutual|combined/i.test(b.name)));
  for (const { rows } of order) {
    const at = rows.slice(0, 60).findIndex((r) => header(r));
    if (at < 0) continue;
    const col = header(rows[at])!;
    const cell = (r: readonly string[], k: Col) => (col[k] === undefined ? undefined : r[col[k]!]);
    const out: BrokerRow[] = [];
    const skipped: string[] = [];
    for (const r of rows.slice(at + 1)) {
      const name = (cell(r, "name") ?? "").trim();
      if (!name || /^(grand )?totals?\b/i.test(name)) continue;
      const [quantity, buyPrice] = [num(cell(r, "quantity")), num(cell(r, "buy"))];
      if (Number.isNaN(quantity) && Number.isNaN(buyPrice)) continue;
      const value = num(cell(r, "value"));
      const lastPrice = num(cell(r, "last")) || (value > 0 && quantity > 0 ? value / quantity : NaN);
      const why = /mutual/i.test(cell(r, "type") ?? "") ? "a mutual fund: add it under Mutual funds" : !(quantity > 0) ? "no quantity" : !(buyPrice > 0) ? "no average price" : !(lastPrice > 0) ? "no price" : null;
      if (why) { skipped.push(`${name.slice(0, 60)}: ${why}`); continue; }
      const long = num(cell(r, "longQty"));
      out.push({ name: name.slice(0, 120), quantity, longQty: long >= 0 ? Math.min(long, quantity) : null, buyPrice, lastPrice, sector: sectorFrom(cell(r, "sector") ?? "", name) });
    }
    if (out.length || skipped.length) return { rows: out, skipped, priceOn: dateIn(rows.slice(0, at).flat().join(" "), today), hasLongQty: out.some((r) => r.longQty !== null) };
  }
  return null;
}

/** Reads a file by its content, not its name. */
export async function readBrokerFile(buf: ArrayBuffer, today: IsoDate): Promise<BrokerFile | null> {
  const zip = buf.byteLength > 4 && new DataView(buf).getUint32(0, true) === 0x04034b50;
  return brokerRows(zip ? await readXlsx(buf) : [{ name: "", rows: parseCsv(new TextDecoder().decode(buf)) }], today);
}

export interface BrokerChoice { months: number; priceOn: IsoDate; owner: Owner; today: IsoDate; newId(): string }

/** The file has no buy dates, so the visitor's rough holding time is used and marked as a guess. */
export function sharesFrom(rows: readonly BrokerRow[], o: BrokerChoice): Share[] {
  const make = (r: BrokerRow, quantity: number, months: number): Share => ({
    id: o.newId(), bucket: "other", kind: "Shares and equity ETFs", name: r.name, quantity, buyPrice: r.buyPrice, lastPrice: r.lastPrice, priceOn: o.priceOn,
    invested: quantity * r.buyPrice, currentValue: quantity * r.lastPrice, ratePct: null, sector: r.sector, purchaseDate: addMonths(o.today, -months), dateGuessed: true,
    ...(o.owner === "Self" ? {} : { owner: o.owner }),
  });
  return rows.flatMap((r) => {
    if (r.longQty === null) return [make(r, r.quantity, o.months)];
    // Long-term units were bought over a year ago, the rest within it.
    const short = r.quantity - r.longQty;
    return [...(r.longQty > 0 ? [make(r, r.longQty, Math.max(13, o.months))] : []), ...(short > 0 ? [make(r, short, Math.min(6, o.months))] : [])];
  });
}

export interface Merge { holdings: Holding[]; updated: number; added: number }
/** Shares already listed keep their buy date, sector and employer tick; only figures change. */
export function mergeShares(existing: readonly Holding[], incoming: readonly Share[]): Merge {
  const key = (h: OtherHolding) => `${ownerOf(h)}|${nameKey(h.name)}`;
  const groups = new Map<string, Share[]>();
  for (const s of incoming) groups.set(key(s), [...(groups.get(key(s)) ?? []), s]);
  let holdings: Holding[] = [...existing];
  let updated = 0;
  let added = 0;
  for (const [k, fresh] of groups) {
    const old = holdings.filter((h): h is Share => isShare(h) && key(h) === k);
    const total = (xs: readonly Share[]) => xs.reduce((n, x) => n + x.quantity, 0);
    const { lastPrice, priceOn } = fresh[0];
    if (!old.length) { holdings.push(...fresh); added++; continue; }
    updated++;
    const sameCount = Math.abs(total(old) - total(fresh)) < 1e-6;
    if (sameCount || old.length === 1) {
      holdings = holdings.map((h) => {
        const mine = old.find((x) => x.id === h.id);
        if (!mine) return h;
        const quantity = sameCount ? mine.quantity : total(fresh);
        const buyPrice = old.length === 1 ? fresh[0].buyPrice! : mine.buyPrice!;
        return { ...mine, quantity, buyPrice, lastPrice, priceOn, invested: quantity * buyPrice, currentValue: quantity * lastPrice! };
      });
    } else {
      const kept = { sector: old[0].sector, employer: old[0].employer };
      holdings = [...holdings.filter((h) => !old.some((x) => x.id === h.id)), ...fresh.map((f) => ({ ...f, ...(kept.sector ? { sector: kept.sector } : {}), ...(kept.employer ? { employer: true } : {}) }))];
    }
  }
  return { holdings, updated, added };
}
