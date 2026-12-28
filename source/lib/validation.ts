import * as z from "zod";
import { BANK_SCHEME_TYPES, CRYPTO_VENUES, GOLD_PURITIES, MF_CATEGORIES, OTHER_KINDS, POLICY_TYPES } from "./types";
import type { BankHolding, CryptoHolding, Holding, InsuranceHolding, MutualFundHolding, OtherHolding, Portfolio } from "./types";
import { yearsBetween } from "./dates";
import { TOKEN_SYMBOLS } from "./tokens";

const PAN = /\b[A-Z]{5}\d{4}[A-Z]\b/i;
const LONG_NUMBER = /(?:\d[\s-]?){9,}/;

/** Free-text labels must not carry identifiers, so they are refused on entry and on import. */
const label = z
  .string().trim().min(1, "Enter a name").max(120, "Keep the name under 120 characters")
  .refine((s) => !PAN.test(s), "This looks like a PAN. Use a plain name instead")
  .refine((s) => !LONG_NUMBER.test(s), "This looks like an account or phone number. Use a plain name instead");

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-03-31").refine((s) => {
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s && s >= "1970-01-01" && s <= "2100-12-31";
}, "This date does not exist");
const money = z.number({ error: "Enter a number" }).positive("Enter an amount above 0").max(1e12, "This amount is too large");
const enteredOn = isoDate.optional();
const id = z.string().min(1).max(64);

export const bankSchema = z.object({
  id, bucket: z.literal("bank"), bankName: label, schemeType: z.enum(BANK_SCHEME_TYPES),
  principal: money,
  ratePct: z.number({ error: "Enter a rate" }).min(0, "The rate cannot be negative").max(25, "Check this rate: it is above 25%"),
  startDate: isoDate, maturityDate: isoDate.nullable(),
  taxSlabPct: z.number().min(0).max(45).nullable(),
  currentValue: money.nullable(), originalSubscriber: z.boolean(), enteredOn,
}).superRefine((h, ctx) => {
  if (h.schemeType !== "Savings" && !h.maturityDate)
    ctx.addIssue({ code: "custom", path: ["maturityDate"], message: "Enter the maturity date" });
  if (h.maturityDate && h.maturityDate <= h.startDate)
    ctx.addIssue({ code: "custom", path: ["maturityDate"], message: "Maturity must be after the start date" });
  if (h.schemeType === "SGB" && h.currentValue === null)
    ctx.addIssue({ code: "custom", path: ["currentValue"], message: "Enter today's value of the bond" });
}) satisfies z.ZodType<BankHolding>;

export const fundSchema = z.object({
  id, bucket: z.literal("mutualFund"), schemeName: label,
  amfiCode: z.string().regex(/^\d{5,6}$/, "AMFI codes have 5 or 6 digits").nullable(),
  category: z.enum(MF_CATEGORIES), invested: money, currentValue: money, units: money.nullable(), purchaseDate: isoDate, enteredOn,
}) satisfies z.ZodType<MutualFundHolding>;

export const cryptoSchema = z.object({
  id, bucket: z.literal("crypto"),
  symbol: z.string().trim().min(1).max(20), coinId: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,99}$/).nullable().default(null),
  quantity: money, buyPrice: money, buyCurrency: z.enum(["INR", "USDT"]),
  venue: z.enum(CRYPTO_VENUES), purchaseDate: isoDate, enteredOn,
}).refine((h) => h.coinId !== null || TOKEN_SYMBOLS.includes(h.symbol), { path: ["symbol"], message: "Find this token under Explore, then add it from there" }) satisfies z.ZodType<CryptoHolding>;

export const insuranceSchema = z.object({
  id, bucket: z.literal("insurance"), policyName: label, policyType: z.enum(POLICY_TYPES), annualPremium: money,
  premiumYears: z.number({ error: "Enter a number of years" }).int("Use whole years").min(1, "Enter at least 1 year").max(60),
  startDate: isoDate, maturityDate: isoDate, maturityAmount: money, sumAssured: money,
  surrenderValue: z.number({ error: "Enter the surrender value, or 0" }).min(0, "This cannot be negative").max(1e12), enteredOn,
}).superRefine((h, ctx) => {
  if (h.maturityDate <= h.startDate) ctx.addIssue({ code: "custom", path: ["maturityDate"], message: "Maturity must be after the start date" });
  else if (yearsBetween(h.startDate, h.maturityDate) < h.premiumYears - 1.01) ctx.addIssue({ code: "custom", path: ["premiumYears"], message: "Premiums cannot run past the maturity date" });
}) satisfies z.ZodType<InsuranceHolding>;

export const otherSchema = z.object({
  id, bucket: z.literal("other"), kind: z.enum(OTHER_KINDS), name: label, invested: money, currentValue: money,
  ratePct: z.number().min(-50).max(50, "Check this rate").nullable(), purchaseDate: isoDate, enteredOn,
  grams: z.number({ error: "Enter a number" }).positive("Enter grams above 0").max(1e6, "Check the weight: it is in grams").nullable().optional(), purity: z.literal(GOLD_PURITIES).optional(),
}).superRefine((h, ctx) => {
  if ((h.kind === "EPF" || h.kind === "NPS") && h.ratePct === null) ctx.addIssue({ code: "custom", path: ["ratePct"], message: "Enter the yearly return" });
}) satisfies z.ZodType<OtherHolding>;

export const holdingSchema: z.ZodType<Holding> = z.discriminatedUnion("bucket", [bankSchema, fundSchema, cryptoSchema, insuranceSchema, otherSchema]);

export const settingsSchema = z.object({
  taxSlabPct: z.number().min(0).max(45), inflationPct: z.number().min(0).max(25), includeCess: z.boolean(),
});

export const portfolioSchema: z.ZodType<Portfolio> = z.object({
  version: z.literal(1), settings: settingsSchema, holdings: z.array(holdingSchema).max(500),
});
