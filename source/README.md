# ArthaGuard

A free, educational portfolio check for Indian retail investors: bank and government schemes, mutual funds, crypto, insurance, retirement money and gold side by side, after tax and inflation. It explains risks. It does not advise, and it is not a SEBI-registered Investment Adviser.

It is a static website. There is no server, login, database, API key or AI. Everything is calculated in the visitor's browser and saved there. `index.html` works alone; the small files beside it add the custom domain, installation, offline use and the daily price file.

Live at https://arthaguard.eknathalabs.com

## Change and publish

Needs Node 20.19 or newer.

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # types, tests, and the finished website in site/
```

Upload everything in `site/` to the root of the GitHub Pages repo.

## Daily price file

`.github/workflows/daily-prices.yml` (kept here as `scripts/daily-prices.yml`) runs twice a day on GitHub, with no key or secret. It runs `source/scripts/update-prices.mjs`, which saves every open fund's NAV (from AMFI), gold, the dollar rate and 24 tokens to `data/latest.json`, then asks GitHub Pages to publish it. The site reads that file only when a live source does not answer. The same run opens an issue called "Rates need an update" when scheme rates are about to end or bank rates are more than 45 days old.

Folders that start with a dot are hidden on many computers and easy to miss when uploading. If `.github` is not in the repo, choose **Add file > Create new file** on GitHub, name it `.github/workflows/daily-prices.yml`, and paste in the text of `daily-prices-copy.txt`. The site works without it.

## Privacy page

It lives at `/#privacy` and is linked from the footer of every page. To show a contact email, open `index.html` on GitHub, find the line marked CONTACT near the top, and type the address between the empty quotes. Turning on any analytics, Cloudflare Web Analytics included, makes the page untrue, so change `components/dashboard/PrivacyPage.tsx` and the date in `lib/privacy.ts` first. Nobody has checked the page against the DPDP Act.

## Update the rates (no build needed)

Small savings rates change every quarter and bank FD rates more often. Open `index.html` on GitHub, find the block marked `RATES` near the top, change the numbers and dates, and commit. Keep the quotes and commas. If the block has a mistake, the site uses its built-in rates. Make the same change in `lib/rates.json` so the next build keeps it.

Until then, visitors see a notice once `validUntil` has passed.

## Where things are

| Path | Role |
|---|---|
| `lib/taxRules.ts` | Every tax rate, limit and caution threshold. Edit this after a Budget |
| `lib/mathEngine.ts` | All calculations, as pure functions |
| `lib/cautionRules.ts` | Caution card wording |
| `lib/rates.json` | Dated scheme and bank FD rates |
| `lib/catalog.ts`, `lib/fitFinder.ts` | Kinds of investment, and the rules that match or rule them out |
| `lib/compare.ts` | Swap check, and same money in different places |
| `lib/stories.ts` | Stress test and lock-in timeline |
| `lib/glossary.ts` | One-line meanings of finance words |
| `lib/prefs.ts` | Theme, language and private mode |
| `scripts/` | Build script, offline worker, app manifest and icons |
| `lib/cautions.ts` | Cautions beside a holding, form, bank, fund, token or swap, and the date reminders |
| `lib/freshness.ts` | Price tags, and when a value counts as old |
| `lib/melt.ts`, `components/home/` | The home page and its example |
| `scripts/update-prices.mjs` | The daily job |
| `lib/marketData.ts` | Fund search and history, and the 250-token list |
| `lib/prices.ts` | Live prices, with cache and fallbacks |
| `lib/samplePortfolio.ts` | Sample holdings and fallback prices |
| `lib/validation.ts` | Input checks, including refusal of PAN and account numbers |
| `tests/helpers/wordingRules.ts` | Tests fail if card text advises, predicts or names a product |
| `db/schema.sql`, `lib/storage.ts` | Ready for Supabase if accounts are ever added |

## Motion rules

Set in `hooks/useMotion.ts` and `app/globals.css`, and meant to be kept:

- Each movement lasts under half a second, plays once, and explains a number.
- Nothing celebrates a gain or flashes a price.
- All motion is off when the device asks for reduced motion.
- No animation or chart library.

## Languages

`lib/i18n.ts` holds the main labels in Hindi, Telugu, Kannada, Tamil and Malayalam. Explanations, tax notes and forms stay in English. **The translations have not been checked by native speakers.** Once they have, remove the notice in `components/dashboard/Header.tsx`.

## Limits kept on purpose

- Suggestions name kinds of investment, never a fund, bank, policy or token to buy.
- Market-linked types show no expected return. In Swap check the visitor must type a rate to test.
- Bank FD rates are a dated table, not live. LIC plans have no free data source, so visitors enter their own quote.
- Token history is limited to 1 year, and fund fees are not listed, because the free sources do not offer them.

## Definitions and limits

- **Prices**: CoinGecko's keyless limit is about 5 calls a minute per IP address. When a source fails, the newer of the last known price and the daily file is shown, with its time.
- **NAVs** come out once a working day. mfapi.in lets a browser read them only through its dated address (`?startDate=&endDate=`), not `/latest`. A NAV turns amber after three working days without a new one, which allows for a holiday.
- **Gold** is the international price from xaus.com, before Indian duty and GST. That source asks for a link, shown in the home page's source list.
- **Old values**: tokens after 1 hour, gold after 36 hours, typed values after 90 days.
- **High rate caution**: more than 1 point above the middle rate of the listed banks for that term.
- **Emergency money**: savings, debt funds, and deposits maturing within 30 days. Fixed deposits that could be broken early are not counted.
- **Yields** look back. Deposits use the contracted rate. Funds, gold and crypto use CAGR, or the plain return under 12 months.
- **Risk score**: asset risk weighted by value (10 to 95), plus 8, 5 or 2 points for each high, medium or low flag. It is a design choice, not an industry standard.
- **Fund overlap** is inferred from category, not from actual fund portfolios.
- **Funds** are treated as one purchase. Add SIP instalments separately for accurate tax.
- **Insurance return** is the yearly rate at which all premiums grow to the maturity amount. Life cover is not valued. For money-back plans, adding payouts to the end slightly understates the return.
- **Policy tax check** covers the premium-to-cover test and the yearly premium limits. It treats every policy over a combined limit as taxable, though the law lets you choose which ones stay within it.
- **Swap check** counts tax due today as a cost, although some of it would be due later anyway.
- **PPF** is compounded yearly from the balance entered. The official method uses monthly lowest balances.
- **USDT buy prices** are converted at today's USDT rate.
- **Not modelled**: surcharge, set-off of capital losses, pre-2018 equity grandfathering, the savings-interest deduction.

Tax rules reviewed 27 December 2026 for tax year 2026-27.
