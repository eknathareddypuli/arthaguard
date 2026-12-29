# ArthaGuard

A free, educational portfolio check for Indian retail investors: bank and government schemes, mutual funds, crypto, insurance, shares, retirement money and gold side by side, less loans, after tax and inflation. It explains risks. It does not advise, and it is not a SEBI-registered Investment Adviser.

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

## Separate pages

`/fd-after-tax/`, `/lic-policy-return/`, `/scam-check/`, `/gold-bill-check/`, `/no-cost-emi/`, `/credit-card-cost/`, `/rent-or-buy/`, `/old-or-new-regime/`, `/home-loan-prepayment/`, `/fd-ladder/`, `/break-fd/`, `/health-policy-check/` and `/find-lost-money/` have their own titles, text and share images, and are listed in `sitemap.xml`. Edit them in `components/pages/pages.tsx`. The share images are `scripts/share*.jpg`, drawn from `scripts/share/card.html`. To have Google list the pages sooner, add the site in Google Search Console and submit `sitemap.xml`.

## Daily price file

`.github/workflows/daily-prices.yml` (kept here as `scripts/daily-prices.yml`) runs twice a day on GitHub, with no key or secret. It runs `source/scripts/update-prices.mjs`, which saves every open fund's NAV (from AMFI), gold, the dollar rate and 24 tokens to `data/latest.json`, then asks GitHub Pages to publish it. The site reads that file only when a live source does not answer. The same run opens an issue called "Rates need an update" when scheme rates are about to end or bank rates are more than 45 days old.

Folders that start with a dot are hidden on many computers and easy to miss when uploading. If `.github` is not in the repo, choose **Add file > Create new file** on GitHub, name it `.github/workflows/daily-prices.yml`, and paste in the text of `daily-prices-copy.txt`. The site works without it.

## Privacy page

It lives at `/#privacy` and is linked from the footer of every page. To show a contact email, open `index.html` on GitHub, find the line marked CONTACT near the top, and type the address between the empty quotes. Turning on any analytics, Cloudflare Web Analytics included, makes the page untrue, so change `components/dashboard/PrivacyPage.tsx` and the date in `lib/privacy.ts` first. Nobody has checked the page against the DPDP Act.

## Update the rates (no build needed)

Small savings rates change every quarter and bank FD rates more often. Open `index.html` on GitHub, find the block marked `RATES` near the top, change the numbers and dates, and commit. Keep the quotes and commas. If the block has a mistake, the site uses its built-in rates. Make the same change in `lib/rates.json` so the next build keeps it.

Until then, visitors see a notice once `validUntil` has passed.

## After the Budget (no build needed)

Open `index.html` on GitHub and find the block marked `BUDGET`. Put the date in `writtenOn` and add one entry a change. Visitors then see only the ones that touch what they own. Until `writtenOn` is filled in, the page says nothing is known yet.

```json
"writtenOn": "2027-02-01",
"changes": [
  { "title": "Short name of the change", "before": "The rule today", "after": "What was proposed", "from": "1 April 2027", "touches": ["funds", "shares"] }
]
```

`touches` can hold: everyone, deposits, government schemes, shares, funds, crypto, gold, insurance, retirement, home loan. When a change becomes law, update `lib/taxRules.ts` too. Set `year` and `expectedOn` for the next Budget afterwards.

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
| `lib/money.ts` | Loans, emergency months, goals, monthly records, backup reminder, calendar file |
| `lib/shares.ts`, `lib/broker.ts` | Sector mix, and reading a broker's holdings file |
| `lib/sip.ts`, `lib/backup.ts` | Units from past NAVs, and the backup file |
| `lib/fundCheck.ts` | Commission Check, Against the Index, Rolling Returns, Bad Days |
| `lib/advanceTax.ts` | Advance tax and its due dates |
| `lib/redFlags.ts` | The red flags page and the spread score |
| `lib/statement.ts` | Reads a CAMS or KFintech statement (PDF) |
| `lib/rhythm.ts` | Monthly note, check-up, milestones, fix list, year page and seasons |
| `lib/ideas.ts`, `lib/lifeEvents.ts` | The daily ideas and the life event checklists |
| `lib/everyday.ts` | Gold bill, EMI or cash, credit card, rent or buy, can I afford this |
| `lib/budget.json` | What the Budget changed |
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

`lib/i18n.ts` holds the main labels in Hindi, Telugu, Kannada, Tamil and Malayalam. Explanations, tax notes and forms stay in English. **The translations have not been checked by native speakers.** `language-check/` holds one sheet a language with every label beside the English, for a speaker to mark and correct. Telugu comes first. After corrections in `lib/i18n.ts`, run `node scripts/language-sheet.mjs` to refresh the sheets. The home page is translated in full only after that check. Once a language is done, remove the notice in `components/dashboard/Header.tsx`.

## Limits kept on purpose

- Suggestions name kinds of investment, never a fund, bank, policy or token to buy.
- Market-linked types show no expected return. In Swap check the visitor must type a rate to test.
- Bank FD rates are a dated table, not live. LIC plans have no free data source, so visitors enter their own quote.
- Shares have no ratings, target prices, tips or live tickers. Exchanges charge for prices, so visitors type them or import a broker file, and each price shows its date.
- No streaks, points, price alerts, pop-ups, community, spending diary, or reading of SMS and email.
- No login, cloud sync, AI chat, product rankings or paid links.
- Token history is limited to 1 year, and fund fees are not listed, because the free sources do not offer them.

## Definitions and limits

- **Prices**: CoinGecko's keyless limit is about 5 calls a minute per IP address. When a source fails, the newer of the last known price and the daily file is shown, with its time.
- **NAVs** come out once a working day. mfapi.in lets a browser read them only through its dated address (`?startDate=&endDate=`), not `/latest`. A NAV turns amber after three working days without a new one, which allows for a holiday.
- **Gold** is the international price from xaus.com, before Indian duty and GST. That source asks for a link, shown in the home page's source list.
- **Old values**: tokens after 1 hour, gold after 36 hours, share prices after 7 days, loan balances after about 6 months, other typed values after 90 days.
- **High rate caution**: more than 1 point above the middle rate of the listed banks for that term.
- **Emergency money**: savings, debt funds, and deposits maturing within 30 days. Fixed deposits that could be broken early are not counted.
- **Yields** look back. Deposits use the contracted rate. Funds, gold and crypto use CAGR, or the plain return under 12 months.
- **Risk score**: asset risk weighted by value (10 to 95), plus 8, 5 or 2 points for each high, medium or low flag. It is a design choice, not an industry standard.
- **Fund overlap** is inferred from category, not from actual fund portfolios.
- **SIPs** are worked out from the monthly amount and dates. The yearly return is dated (XIRR), and each instalment is taxed on its own date. Without units from past NAVs, the split between instalments assumes steady growth.
- **Broker files** are found by column names: a share name, a quantity and an average price. This was tested on files made to look like Zerodha's and Groww's, not on real ones. They hold no buy dates, so an imported date is a rough one and is marked as such.
- **Fund statements** must be the detailed kind. Each row is checked against the unit balance printed beside it, and a fund that does not add up is left out and named. Sold units leave oldest first. A daily NAV is linked only when the ISIN matches. This was built from the published layout and tested on an invented statement, not on a real one. `pdf/` holds pdf.js (Apache 2.0), which loads only when somebody opens a PDF.
- **Commission Check** pairs a regular and a direct plan only when every other word of the name is the same. It works for growth plans, from 2013.
- **Against the Index** uses four index funds as yardsticks, set in `YARDSTICKS`. Their own small cost makes the index look slightly worse than it was.
- **Rolling Returns** and the falls chart take one reading a week. **Bad Days** counts falls of 5% or more, in calendar days.
- **Advance tax** covers one resident's income outside salary, with cess, at one slab. No surcharge or rebate. Once a sale is noted in What I Sold, the three typed gains are ignored, and each due date counts only sales made by then. Dates and the ₹10,000 limit are in `lib/advanceTax.ts`.
- **Spread score** is three equal parts of our own: kinds, names, and the largest name. It is not an industry standard.
- **Cover Check** and **Retirement Check** are arithmetic on the visitor's own figures. The site never suggests a growth rate.
- **Gold bill**: 3% GST on the whole bill and ₹75 a piece for hallmarking, checked in December 2026. Both are in `lib/everyday.ts`.
- **Rent or buy** gives the rise in home prices at which both come out level, so the site never guesses one. Whoever pays less is assumed to save the difference.
- **Usual spending** is the middle of the last three months typed in.
- **Daily ideas** repeat after about two months. They are written by hand and need a yearly read-through.
- **Family**: tax slab, the ₹1.25L exemption, policy limits and the ₹5L deposit insurance limit are applied per person.
- **Loans** are rolled forward monthly from the balance entered. Goals add inflation and assume no growth.
- **Monthly records**: "money put in" is the change in amounts invested. A sale noted in What I Sold counts its profit as growth. A holding that was only removed shows as money taken out.
- **Insurance return** is the yearly rate at which all premiums grow to the maturity amount. Life cover is not valued. For money-back plans, adding payouts to the end slightly understates the return.
- **Policy tax check** covers the premium-to-cover test and the yearly premium limits. It treats every policy over a combined limit as taxable, though the law lets you choose which ones stay within it.
- **Swap check** counts tax due today as a cost, although some of it would be due later anyway.
- **PPF** is compounded yearly from the balance entered. The official method uses monthly lowest balances.
- **USDT buy prices** are converted at today's USDT rate.
- **What I Sold** (`lib/sales.ts`): oldest units first. A long-term loss meets long-term gains only, a short-term loss goes to the highest rate first, and crypto losses never count. The tax site may set losses off in another order.
- **Old or New Regime** (`lib/regime.ts`): slabs, rebates, limits and surcharge for 2026-27. Update it after each Budget, with `lib/taxRules.ts`.
- **My Target Mix** splits hybrid funds, NPS and ULIPs by a typical mix. 5 points of drift turns amber.
- **Retiring in a Bad Year** uses the Nifty 50 with dividends for 2000 to 2025, typed into `SHARE_YEARS` in `lib/retire.ts`. Add one figure each January and raise `LAST_YEAR`.
- **Health Policy Check** and **Find Lost Money** hold rules and addresses checked in December 2026, in `lib/health.ts` and `components/pages/more.tsx`. Read them through once a year.
- **Not modelled**: surcharge (except in Old or New Regime), pre-2018 equity grandfathering, the savings-interest deduction.

Tax rules reviewed 27 December 2026 for tax year 2026-27.

## Loans, tips and calculators

`lib/loans.ts` holds the loan maths, the lender letter and the RBI links. `lib/improve.ts` writes the Ways to Improve tips: at most five in an area, none when nothing is wrong, and never advice to buy or sell. `lib/calc.ts` holds the ten calculators, which open at `#calc/<name>`. Their tests are in `tests/loans.test.ts`.
