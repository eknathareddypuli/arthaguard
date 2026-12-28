import { addMonths, monthsBetween } from "./dates";
import { BANK_SCHEME_TYPES, CRYPTO_VENUES, MF_CATEGORIES, OTHER_KINDS, OWNERS, POLICY_TYPES, SECTORS } from "./types";
import type { Holding, IsoDate } from "./types";
import { holdingSchema } from "./validation";

export const CSV_COLUMNS = [
  "bucket", "name", "type", "amount", "current_value", "rate_pct", "start_date", "maturity_date",
  "tax_slab_pct", "original_subscriber", "amfi_code", "units", "holding_months", "quantity", "buy_price", "buy_currency", "coin_id",
  "premium_years", "maturity_amount", "sum_assured", "grams", "purity",
  "last_price", "price_date", "sector", "employer", "sip_monthly", "sip_end", "sip_counted_to", "owner", "purchases",
] as const;
type Row = Record<(typeof CSV_COLUMNS)[number], string>;

/** RFC 4180 reader: quoted fields, doubled quotes, CRLF and a BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const num = (s: string): number | null => {
  const t = s.replace(/[₹,\s%]/g, "");
  return t === "" ? null : Number(t);
};
const match = <T extends string>(s: string, options: readonly T[]) =>
  options.find((o) => o.toLowerCase() === s.trim().toLowerCase()) ?? s.trim();

/** Domain field -> CSV column, so errors use the names in the file. */
const COLUMN_OF: Record<string, string> = {
  bankName: "name", schemeName: "name", symbol: "name", schemeType: "type", category: "type", venue: "type",
  principal: "amount", invested: "amount", currentValue: "current_value", ratePct: "rate_pct", startDate: "start_date",
  maturityDate: "maturity_date", taxSlabPct: "tax_slab_pct", amfiCode: "amfi_code", purchaseDate: "start_date or holding_months",
  buyPrice: "buy_price", buyCurrency: "buy_currency", policyName: "name", policyType: "type", kind: "type",
  annualPremium: "amount", premiumYears: "premium_years", maturityAmount: "maturity_amount", sumAssured: "sum_assured", surrenderValue: "current_value",
  lastPrice: "last_price", priceOn: "price_date", sip: "sip_monthly", sipEnd: "sip_end", lots: "purchases",
};

export interface CsvResult { holdings: Holding[]; errors: { line: number; message: string }[] }

export function holdingsFromCsv(text: string, today: IsoDate, newId: () => string): CsvResult {
  const [header, ...body] = parseCsv(text);
  if (!header) return { holdings: [], errors: [{ line: 1, message: "The file is empty." }] };
  const cols = header.map((h) => h.trim().toLowerCase());
  const missing = ["bucket", "name"].filter((c) => !cols.includes(c));
  if (missing.length) return { holdings: [], errors: [{ line: 1, message: `Missing column: ${missing.join(", ")}. Download the template to see the layout.` }] };

  const holdings: Holding[] = [];
  const errors: CsvResult["errors"] = [];
  body.slice(0, 500).forEach((cells, i) => {
    const r = Object.fromEntries(CSV_COLUMNS.map((c) => [c, cols.includes(c) ? (cells[cols.indexOf(c)] ?? "").trim() : ""])) as Row;
    const parsed = holdingSchema.safeParse({ ...(toHolding(r, today, newId()) as object), ...(r.owner ? { owner: match(r.owner, OWNERS) } : {}) });
    if (parsed.success) holdings.push(parsed.data);
    else {
      const issue = parsed.error.issues[0];
      const field = COLUMN_OF[String(issue.path[0])] ?? issue.path.join(".");
      errors.push({ line: i + 2, message: issue.path[0] === "bucket" ? `Unknown bucket "${r.bucket.slice(0, 30)}". Use bank, fund, crypto, insurance or other.` : `${field ? `${field}: ` : ""}${issue.message}` });
    }
  });
  if (body.length > 500) errors.push({ line: 502, message: "Only the first 500 rows were read." });
  return { holdings, errors };
}

function toHolding(r: Row, today: IsoDate, id: string): unknown {
  const months = num(r.holding_months);
  const purchaseDate = r.start_date || (months !== null && Number.isFinite(months) ? addMonths(today, -Math.max(0, Math.trunc(months))) : "");
  switch (r.bucket.toLowerCase()) {
    case "bank":
      return {
        id, bucket: "bank", bankName: r.name, schemeType: match(r.type, BANK_SCHEME_TYPES),
        principal: num(r.amount), ratePct: num(r.rate_pct), startDate: r.start_date, maturityDate: r.maturity_date || null,
        taxSlabPct: num(r.tax_slab_pct), currentValue: num(r.current_value),
        originalSubscriber: /^(yes|true|y|1)$/i.test(r.original_subscriber),
      };
    case "fund":
    case "mutualfund":
    case "mutual fund":
      return {
        id, bucket: "mutualFund", schemeName: r.name, amfiCode: r.amfi_code || null,
        category: match(r.type, MF_CATEGORIES),
        invested: num(r.amount), currentValue: num(r.current_value) ?? num(r.amount), units: num(r.units), purchaseDate,
        ...(r.sip_monthly ? { sip: { monthly: num(r.sip_monthly), endDate: r.sip_end || null, countedTo: r.sip_counted_to || today } } : {}),
        ...(r.purchases ? { lots: r.purchases.split("|").map((x) => { const [date, units, cost] = x.trim().split(/\s+/); return { date, units: Number(units), cost: Number(cost) }; }) } : {}),
      };
    case "crypto":
      return {
        id, bucket: "crypto", symbol: r.name.toUpperCase(), quantity: num(r.quantity), buyPrice: num(r.buy_price),
        buyCurrency: (r.buy_currency || "INR").toUpperCase(),
        venue: match(r.type || "Indian exchange", CRYPTO_VENUES), purchaseDate, coinId: r.coin_id || null,
      };
    case "insurance":
      return {
        id, bucket: "insurance", policyName: r.name, policyType: match(r.type || "Traditional", POLICY_TYPES), annualPremium: num(r.amount),
        premiumYears: num(r.premium_years), startDate: r.start_date, maturityDate: r.maturity_date, maturityAmount: num(r.maturity_amount),
        sumAssured: num(r.sum_assured), surrenderValue: num(r.current_value),
      };
    case "other": {
      const [q, buy, last] = [num(r.quantity), num(r.buy_price), num(r.last_price)];
      const share = q && buy && last ? { quantity: q, buyPrice: buy, lastPrice: last, priceOn: r.price_date || today, ...(r.sector ? { sector: match(r.sector, SECTORS) } : {}), ...(/^(yes|true|y|1)$/i.test(r.employer) ? { employer: true } : {}) } : {};
      return { id, bucket: "other", kind: match(r.type, OTHER_KINDS), name: r.name, invested: q && buy && last ? q * buy : num(r.amount), currentValue: q && buy && last ? q * last : num(r.current_value), ...share, ratePct: num(r.rate_pct), purchaseDate, ...(r.grams ? { grams: num(r.grams), purity: num(r.purity.replace(/k$/i, "")) ?? 24 } : {}) };
    }
    default:
      return { id, bucket: r.bucket };
  }
}

function escapeCell(v: string | number | boolean | null): string {
  let s = v === null ? "" : String(v);
  // A leading = + - @ would run as a formula when the file is opened in a spreadsheet.
  if (typeof v === "string" && /^[=+\-@\t]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function holdingsToCsv(holdings: readonly Holding[], today: IsoDate): string {
  const lines = holdings.map((h) => {
    const r: Partial<Record<keyof Row, string | number | boolean | null>> =
      h.bucket === "bank"
        ? { bucket: "bank", name: h.bankName, type: h.schemeType, amount: h.principal, current_value: h.currentValue, rate_pct: h.ratePct, start_date: h.startDate, maturity_date: h.maturityDate, tax_slab_pct: h.taxSlabPct, original_subscriber: h.schemeType === "SGB" ? (h.originalSubscriber ? "yes" : "no") : null }
        : h.bucket === "mutualFund"
          ? { bucket: "fund", name: h.schemeName, type: h.category, amount: h.invested, current_value: h.currentValue, amfi_code: h.amfiCode, units: h.units, start_date: h.purchaseDate, holding_months: monthsBetween(h.purchaseDate, today), sip_monthly: h.sip?.monthly ?? null, sip_end: h.sip?.endDate ?? null, sip_counted_to: h.sip?.countedTo ?? null, purchases: h.lots?.map((l) => `${l.date} ${l.units} ${l.cost}`).join("|") ?? null }
          : h.bucket === "insurance"
            ? { bucket: "insurance", name: h.policyName, type: h.policyType, amount: h.annualPremium, premium_years: h.premiumYears, start_date: h.startDate, maturity_date: h.maturityDate, maturity_amount: h.maturityAmount, sum_assured: h.sumAssured, current_value: h.surrenderValue }
            : h.bucket === "other"
              ? { bucket: "other", name: h.name, type: h.kind, amount: h.invested, current_value: h.currentValue, rate_pct: h.ratePct, start_date: h.purchaseDate, grams: h.grams ?? null, purity: h.grams ? h.purity ?? 24 : null, quantity: h.quantity ?? null, buy_price: h.buyPrice ?? null, last_price: h.lastPrice ?? null, price_date: h.priceOn ?? null, sector: h.sector ?? null, employer: h.employer ? "yes" : null }
          : { bucket: "crypto", coin_id: h.coinId, name: h.symbol, type: h.venue, quantity: h.quantity, buy_price: h.buyPrice, buy_currency: h.buyCurrency, start_date: h.purchaseDate, holding_months: monthsBetween(h.purchaseDate, today) };
    r.owner = h.owner ?? null;
    return CSV_COLUMNS.map((c) => escapeCell(r[c] ?? null)).join(",");
  });
  return [CSV_COLUMNS.join(","), ...lines].join("\r\n") + "\r\n";
}
