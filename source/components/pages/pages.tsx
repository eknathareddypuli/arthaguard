"use client";
import { useState, type ReactNode } from "react";
import { PolicyChecker } from "@/components/dashboard/PolicyChecker";
import { ScamCheck } from "@/components/dashboard/ScamCheck";
import { Mark } from "@/components/dashboard/icons";
import { Field, Input, Select } from "@/components/ui/field";
import { LoanTools } from "@/components/dashboard/LoanTools";
import { BreakTool, HealthTool, LadderTool, LostTool, RegimeTool } from "./more";
import { Big, num, Row, Rows, span, Split, useBoxes } from "./parts";
import { cardFixed, cardMinimum, cardYearlyPct, emiOrCash, GOLD, goldBill, rentOrBuy } from "@/lib/everyday";
import { fdAfterTax } from "@/lib/fd";
import { exampleInr, formatPct } from "@/lib/format";
import { DEFAULT_SETTINGS } from "@/lib/samplePortfolio";
import { DISCLAIMER, TAX_RULES } from "@/lib/taxRules";
import { TAX_SLABS } from "@/lib/types";

/** Pages with their own address, so a search can lead straight to one tool. Text is in the HTML before any script runs. */
export const PAGES = [
  {
    slug: "fd-after-tax", nav: "FD after tax", title: "FD after tax calculator: what you really keep",
    description: "See what a fixed deposit leaves you after your tax slab and inflation. Free, no login, for savers in India.",
    h1: "What does your FD leave after tax?", lead: "The bank shows one number. Tax and rising prices take their share of it.",
  },
  {
    slug: "lic-policy-return", nav: "LIC policy return", title: "LIC policy return calculator: the yearly return in your quote",
    description: "Turn the premium and maturity amount in an LIC or other policy quote into a yearly return, after tax. Free, no login.",
    h1: "What does your policy earn a year?", lead: "A large maturity amount can still be a small yearly return. Put in the figures from your quote.",
  },
  {
    slug: "scam-check", nav: "Scam check", title: "Investment scam check: seven warning signs and where to verify",
    description: "Check an investment offer for common warning signs, then verify it with SEBI, RBI and the 1930 cybercrime helpline.",
    h1: "Is this investment offer a scam?", lead: "Go through the signs before you pay. Then check the name with an official source.",
  },
  {
    slug: "gold-bill-check", nav: "Gold bill check", title: "Gold jewellery bill calculator: check the price before you pay",
    description: "Work out what a gold bill should be: weight, purity, making charges, 3% GST and hallmarking. Free, no login.",
    h1: "Is this gold bill right?", lead: "Copy four figures from the jeweller. See what the bill should be, and how much of it is not gold.",
  },
  {
    slug: "no-cost-emi", nav: "EMI or cash", title: "No-cost EMI calculator: what it really costs a year",
    description: "Find the real yearly cost of a no-cost EMI, with the lost discount, processing fee and GST counted. Free, no login.",
    h1: "Is no-cost EMI really free?", lead: "A lost discount, a fee and a little GST can add up to a real interest rate.",
  },
  {
    slug: "credit-card-cost", nav: "Credit card cost", title: "Credit card minimum payment calculator: months and interest",
    description: "See how long a credit card balance takes to clear if you pay only the minimum, and what a fixed amount changes.",
    h1: "What does paying the minimum cost?", lead: "The minimum keeps the account in good standing. It hardly touches what you owe.",
  },
  {
    slug: "rent-or-buy", nav: "Rent or buy", title: "Rent or buy a home calculator for India",
    description: "Compare renting and buying with your own numbers, and see how much home prices must rise for buying to come out ahead.",
    h1: "Rent or buy?", lead: "Nobody knows what home prices will do. So this shows how much they would have to rise.",
  },
  {
    slug: "old-or-new-regime", nav: "Old or new regime", title: "Old or new tax regime calculator for 2026-27",
    description: "Compare income tax under the old and new regimes for 2026-27, and see the deductions at which the two are level. Free, no login.",
    h1: "Old regime or new?", lead: "Your tax both ways, and how much in deductions the old one needs to catch up.",
  },
  {
    slug: "home-loan-prepayment", nav: "Home loan prepayment", title: "Home loan prepayment calculator: end your loan sooner",
    description: "See how many years and rupees an extra EMI, a yearly rise or a part payment takes off your home loan. Free, no login.",
    h1: "End your home loan sooner", lead: "Small extra payments cut years off a long loan. Type three figures and see which change does the most.",
  },
  {
    slug: "fd-ladder", nav: "FD ladder", title: "FD ladder calculator: money that comes free every year",
    description: "Split one sum into several fixed deposits that mature one after another, and see dates, rates and what you keep after tax.",
    h1: "Build an FD ladder", lead: "One big deposit locks everything. Several, ending one after another, keep some of it within reach.",
  },
  {
    slug: "break-fd", nav: "Break an FD", title: "Should I break my FD? Premature withdrawal calculator",
    description: "Compare the penalty for breaking a fixed deposit with the gain from a higher rate, after tax. Free, no login.",
    h1: "Break this FD, or leave it?", lead: "A higher rate looks good until the penalty is counted. See both on the same day.",
  },
  {
    slug: "health-policy-check", nav: "Health policy check", title: "Health insurance policy check: ten questions to ask yours",
    description: "Find the weak spots in your own health policy: room rent limits, co-payment, waiting periods and more. No insurer is recommended.",
    h1: "Will your health policy really pay?", lead: "Ten questions to put to the policy you already have. No insurer is named, and nothing is sold.",
  },
  {
    slug: "find-lost-money", nav: "Find lost money", title: "Find unclaimed money: old deposits, shares, PF, insurance, funds",
    description: "Where to search for forgotten bank deposits, mutual funds, shares, insurance and PF in India, with the official sites and what each asks for.",
    h1: "Is there money you forgot?", lead: "Old deposits, policies and shares wait for years. Searching is free, and so is claiming.",
  },
] as const;
export type Slug = (typeof PAGES)[number]["slug"];

function FdTool() {
  const [v, setV] = useState({ amount: "500000", rate: "7", years: "3", slab: "30", inflation: "6" });
  const [amount, rate, years, slab, inflation] = [v.amount, v.rate, v.years, v.slab, v.inflation].map(num);
  const problem = !(amount > 0 && amount <= 1e11) ? "Enter the amount you deposit." : !(rate > 0 && rate <= 20) ? "Enter a rate between 0 and 20%." : !(years > 0 && years <= 20) ? "Enter a term of up to 20 years." : !(inflation >= 0 && inflation <= 25) ? "Enter inflation between 0 and 25%." : null;
  const r = problem ? null : fdAfterTax({ amount, ratePct: rate, years, slabPct: slab, inflationPct: inflation });
  const box = (k: keyof typeof v, label: string, hint?: string) => <Field id={`fd-${k}`} label={label} hint={hint}>{(a) => <Input {...a} inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="grid content-start gap-4 sm:grid-cols-2">
        {box("amount", "Amount you deposit (₹)")}
        {box("rate", "Interest rate (% a year)")}
        {box("years", "Years")}
        <Field id="fd-slab" label="Your tax slab" hint="4% cess is added">{(a) => <Select {...a} value={v.slab} onChange={(e) => setV({ ...v, slab: e.target.value })}>{TAX_SLABS.map((s) => <option key={s} value={s}>{s}%</option>)}</Select>}</Field>
        {box("inflation", "Inflation (% a year)", "6% is an assumption. Change it to test")}
      </div>
      <div aria-live="polite" className="rounded-xl bg-muted p-5">
        {!r ? <p>{problem}</p> : (
          <>
            <p className="text-muted-foreground">Yearly return after tax</p>
            <p className="num mt-1 text-5xl font-semibold leading-none">{formatPct(r.postTaxPct, 2)}</p>
            <p className="num mt-2">{r.realPct < -0.005 ? `After inflation, you lose ${formatPct(-r.realPct, 2)} a year in what the money buys.` : `After inflation, ${formatPct(r.realPct, 2)} a year is left.`}</p>
            <dl className="num mt-5 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
              <dt>The bank pays you</dt><dd className="text-right font-medium">{exampleInr(amount + r.interest)}</dd>
              <dt>Interest in that</dt><dd className="text-right font-medium">{exampleInr(r.interest)}</dd>
              <dt>Tax on the interest</dt><dd className="text-right font-medium">{exampleInr(r.tax)}</dd>
              <dt>You keep</dt><dd className="text-right font-semibold">{exampleInr(r.kept)}</dd>
              <dt>What that buys, in today&apos;s money</dt><dd className="text-right font-semibold">{exampleInr(r.todayMoney)}</dd>
            </dl>
            {amount + r.interest > TAX_RULES.dicgcLimitInr && <p className="mt-4 rounded-lg bg-amber-100 p-3 text-sm text-amber-950">Deposit insurance covers ₹5 lakh per person at each bank, interest included. This deposit goes above that.</p>}
          </>
        )}
      </div>
    </div>
  );
}

function GoldTool() {
  const f = useBoxes({ grams: "10", rate: "10000", making: "12", stones: "", pieces: "1", billed: "", carat: "22", makingIs: "percent" }, "gb");
  const [g, rate, making, stones, pieces] = (["grams", "rate", "making", "stones", "pieces"] as const).map(f.n);
  const ok = g > 0 && g <= 100_000 && rate > 0 && making >= 0 && stones >= 0 && pieces >= 0;
  const r = ok ? goldBill({ grams: g, carat: Number(f.v.carat), ratePerGram: rate, making, makingIs: f.v.makingIs as "percent", stones, pieces, billed: f.v.billed.trim() ? f.n("billed") : null }) : null;
  return (
    <Split left={<>
      {f.box("grams", "Gold weight (grams)", "Net weight, without stones")}
      <Field id="gb-carat" label="Purity">{(a) => <Select {...a} value={f.v.carat} onChange={(e) => f.set("carat", e.target.value)}>{["24", "22", "20", "18", "14"].map((c) => <option key={c} value={c}>{c} carat</option>)}</Select>}</Field>
      {f.box("rate", "Shop's rate for that purity (₹ a gram)", "Example figure. Ask for today's")}
      <Field id="gb-is" label="Making charge is">{(a) => <Select {...a} value={f.v.makingIs} onChange={(e) => f.set("makingIs", e.target.value)}><option value="percent">a % of the gold value</option><option value="gram">₹ for each gram</option><option value="flat">one amount (₹)</option></Select>}</Field>
      {f.box("making", "Making charge", "Include any wastage")}
      {f.box("stones", "Stones, if any (₹)")}
      {f.box("pieces", "Hallmarked pieces", `₹${GOLD.hallmarkFeeInr} each, plus GST`)}
      {f.box("billed", "Total on the bill (₹)", "To compare. Leave empty if you have none yet")}
    </>} right={!r ? <p>Enter the weight and the rate.</p> : <>
      <Big label="The bill should be about">{exampleInr(r.total)}</Big>
      {r.over !== null && <p className="mt-2 text-lg font-semibold">{Math.abs(r.over) <= Math.max(50, r.total * 0.002) ? "The bill matches." : r.over > 0 ? <span className="text-rose-700">The bill is {exampleInr(r.over)} higher. Ask what the extra is for.</span> : `The bill is ${exampleInr(-r.over)} lower.`}</p>}
      <Rows><Row k="Gold" v={exampleInr(r.gold)} /><Row k="Making charge" v={exampleInr(r.making)} />{stones > 0 && <Row k="Stones" v={exampleInr(stones)} />}<Row k={`GST, ${GOLD.gstPct}% of all that`} v={exampleInr(r.gst)} />{r.hallmark > 0 && <Row k="Hallmarking" v={exampleInr(r.hallmark)} />}<Row strong k="Not gold" v={`${exampleInr(r.extra)} (${formatPct(r.extraPct, 0)})`} /></Rows>
      <p className="mt-4 text-sm">The gold price would have to rise about {formatPct(r.extraPct, 0)} before a shop that pays only for the gold gives you your money back. The piece holds {r.pure.toFixed(2)} g of pure gold.</p>
    </>} />
  );
}

function EmiTool() {
  const f = useBoxes({ price: "60000", discount: "4000", months: "6", down: "", fee: "199", bank: "15" }, "nc");
  const [price, discount, months, down, fee, bank] = (["price", "discount", "months", "down", "fee", "bank"] as const).map(f.n);
  const ok = price > 0 && discount >= 0 && discount < price && Number.isInteger(months) && months >= 1 && months <= 60 && down >= 0 && down < price - discount && fee >= 0 && bank >= 0 && bank <= 60;
  const r = ok ? emiOrCash({ cash: price - discount, emi: (price - down) / months, months, down, fee, interestGstPct: 18, bankRatePct: bank }) : null;
  return (
    <Split left={<>
      {f.box("price", "Price on EMI (₹)")}{f.box("discount", "Discount you would get for paying at once (₹)", "Cash, UPI or card offers you lose by taking the EMI")}
      {f.box("months", "Number of EMIs")}{f.box("down", "Down payment (₹)")}
      {f.box("fee", "Processing fee, with GST (₹)")}{f.box("bank", "Bank's own rate (% a year)", "In the small print. The bank charges 18% GST on this hidden interest")}
    </>} right={!r ? <p>Check the figures. The discount and down payment must be below the price.</p> : <>
      <Big label="The real cost, as a yearly rate">{r.extra < 1 ? "Free" : r.yearlyPct === null ? "Very high" : formatPct(r.yearlyPct)}</Big>
      <p className="mt-2 text-lg font-semibold">{r.extra < 1 ? "It costs no more than paying at once." : `${exampleInr(r.extra)} more than paying at once.`}</p>
      <Rows><Row k="Paying at once" v={exampleInr(price - discount)} /><Row k={`${months} EMIs of ${exampleInr((price - down) / months)}`} v={exampleInr(price - down)} />{down > 0 && <Row k="Down payment" v={exampleInr(down)} />}<Row k="Processing fee" v={exampleInr(fee)} /><Row k="GST on the bank's interest" v={exampleInr(r.gst)} /><Row strong k="Total with EMI" v={exampleInr(r.total)} /></Rows>
    </>} />
  );
}

function CardTool() {
  const f = useBoxes({ owed: "50000", rate: "3.5", min: "2", minInr: "200", fixed: "5000" }, "cc");
  const [owed, rate, min, minInr, fixed] = (["owed", "rate", "min", "minInr", "fixed"] as const).map(f.n);
  const ok = owed > 0 && owed <= 1e8 && rate > 0 && rate <= 6 && min > 0 && min <= 100 && minInr >= 0 && fixed > 0;
  const d = { owed, monthlyPct: rate, gstPct: 18, minPct: min, minInr, fixed };
  const [a, b] = ok ? [cardMinimum(d), cardFixed(d)] : [null, null];
  return (
    <Split left={<>
      {f.box("owed", "Balance on the card (₹)")}{f.box("rate", "Interest a month (%)", "On your statement. Often 3% to 3.75%")}
      {f.box("min", "Minimum due: share of the balance (%)", "On top of that month's interest")}{f.box("minInr", "Never less than (₹)")}
      {f.box("fixed", "Or pay this much every month (₹)")}
    </>} right={!a || !b ? <p>Check the figures.</p> : <>
      <Big label="Paying only the minimum takes">{a.months === null ? "Over 100 years" : span(a.months)}</Big>
      <p className="mt-2 text-lg font-semibold">{exampleInr(a.interest)} in interest and GST, on {exampleInr(owed)} owed.</p>
      <Rows><Row k={`Paying ${exampleInr(fixed)} a month`} v={b.months === null ? "Never clears" : span(b.months)} strong />{b.months !== null && <><Row k="Interest and GST that way" v={exampleInr(b.interest)} /><Row k="Saved" v={exampleInr(Math.max(0, a.interest - b.interest))} strong /></>}<Row k="Yearly rate, with GST" v={formatPct(cardYearlyPct(d), 0)} /></Rows>
      {b.months === null && <p className="mt-3 text-sm text-rose-700">That amount does not cover the month&apos;s interest of {exampleInr((owed * rate * 1.18) / 100)}.</p>}
      <p className="mt-4 text-sm">This assumes no new spending on the card. While a balance is carried, new purchases usually lose their interest-free days too.</p>
    </>} />
  );
}

function RentTool() {
  const f = useBoxes({ price: "8000000", down: "2000000", costs: "7", loan: "8.5", loanYears: "20", upkeep: "1", rent: "22000", rise: "5", savings: "5", years: "10", growth: "" }, "rb");
  const [price, down, costs, loan, loanYears, upkeep, rent, rise, savings, years] = (["price", "down", "costs", "loan", "loanYears", "upkeep", "rent", "rise", "savings", "years"] as const).map(f.n);
  const ok = price > 0 && down >= 0 && down <= price && [costs, loan, upkeep, rise, savings].every((x) => x >= 0 && x <= 30) && loanYears >= 1 && loanYears <= 40 && Number.isInteger(years) && years >= 1 && years <= 40 && rent > 0;
  const r = ok ? rentOrBuy({ price, down, costsPct: costs, loanPct: loan, loanYears, upkeepPct: upkeep, rent, rentRisePct: rise, savingsPct: savings, years }) : null;
  const g = f.v.growth.trim() ? f.n("growth") : null;
  const gap = r && g !== null && g > -50 && g < 50 ? r.homeAt(g) - r.renter : null;
  return (
    <Split left={<>
      {f.box("price", "Home price (₹)")}{f.box("rent", "Rent for a similar home (₹ a month)")}
      {f.box("down", "Down payment (₹)")}{f.box("costs", "Stamp duty, registration and moving in (%)")}
      {f.box("loan", "Home loan rate (% a year)")}{f.box("loanYears", "Loan for (years)")}
      {f.box("upkeep", "Upkeep and property tax (% of price a year)")}{f.box("rise", "Rent goes up each year by (%)")}
      {f.box("savings", "What your savings earn, after tax (%)", "About what a deposit leaves")}{f.box("years", "You would stay for (years)")}
      {f.box("growth", "Test a yearly rise in home prices (%)", "Your own guess, if you want one")}
    </>} right={!r ? <p>Check the figures. The down payment cannot be above the price.</p> : <>
      <Big label={`Over ${years} years, buying comes out ahead only if home prices rise more than`}>{formatPct(Math.max(-99, r.breakEvenPct))} <span className="text-2xl">a year</span></Big>
      {gap !== null && <p className="mt-2 text-lg font-semibold">{Math.abs(gap) < price * 0.005 ? `At ${formatPct(g!)} the two end about level.` : `At ${formatPct(g!)} ${gap > 0 ? "buying" : "renting"} ends ${exampleInr(Math.abs(gap))} ahead.`}</p>}
      <Rows><Row k="Buying, a month at first" v={exampleInr(r.firstOwn)} /><Row k="Renting, a month at first" v={exampleInr(rent)} /><Row k={`Rent paid over ${years} years`} v={exampleInr(r.rentPaid)} /><Row k="The renter would have saved" v={exampleInr(r.renter)} strong /><Row k="Loan still owed by the buyer" v={exampleInr(r.owed)} strong /></Rows>
      <p className="mt-4 text-sm">Whoever pays less in a month is assumed to save the difference. If you would spend it instead, buying looks better than this. Selling costs and tax on the sale are not counted. A home is also a place to live, which no sum can price.</p>
    </>} />
  );
}

const MORE: Record<Slug, readonly [string, ReactNode][]> = {
  "home-loan-prepayment": [
    ["Why does a small extra payment save so much?", "In the early years, most of the EMI is interest. An extra payment goes fully to what you owe, so every later month charges interest on less."],
    ["Can the bank charge me for paying early?", "Not on a floating-rate loan taken by a person for anything but business. On a fixed rate, the charge has to be stated in the loan papers. The tab Ask your lender links to the RBI rule."],
    ["What should come before a prepayment?", "Two things. Emergency money, because a payment cannot be taken back. And any loan with a higher rate, such as a card balance, because the same rupees save more there."],
    ["Does it affect my tax?", "It can. In the old regime, home loan interest and principal lower your tax up to set limits, so less interest can mean a smaller deduction. In the new regime, a home you live in gets no deduction for interest."],
  ],
  "old-or-new-regime": [
    ["Which one applies if I do nothing?", "The new regime. To use the old one, you choose it, usually when you file. Salaried people can choose again each year. With business income, changing back is limited."],
    ["Why can ₹12.75 lakh of salary be tax-free?", "In the new regime, a rebate removes the tax on taxable income up to ₹12 lakh, and salaried people first take off a ₹75,000 standard deduction. Just above that line, the tax cannot be more than the income over it."],
    ["What do I give up in the new regime?", "Most deductions: PF, PPF and ELSS, health premiums, rent allowance, and interest on a home you live in. Your employer's own NPS payment still counts in both, up to a limit."],
    ["Do gains on shares change the answer?", "They are taxed at the same special rates in both, so they are left out here. A large gain can still change the surcharge, so ask a CA if your income is above ₹50 lakh."],
  ],
  "fd-ladder": [
    ["What is the point of a ladder?", "Something matures regularly. You can use it if you need it, or put it back at that day's rate. You do not have to guess where rates go."],
    ["When is one deposit simpler?", "When you know the exact day you need the money, or when long deposits pay clearly more and you will not need any of it before then."],
    ["Should they be at different banks?", "Insurance covers ₹5 lakh per person at each bank, interest included. Above that, spreading them keeps more of it insured."],
    ["Will each one be renewed by itself?", "Many banks renew a deposit unless you say no. Choose the instruction when you open it, and note the dates."],
  ],
  "break-fd": [
    ["Why do I not get my own rate until today?", "For an early exit, banks usually pay the rate for the time the deposit really ran, less a penalty. That rate is often below the one you were promised for the full term."],
    ["Is there another way to get cash?", "Most banks lend against a deposit, at a rate a little above what it earns, and the deposit keeps running. For a short need, compare that cost with the penalty."],
    ["Can every deposit be broken?", "No. A five-year tax-saver deposit is locked, and some deposits are sold as non-callable. Check the receipt."],
    ["What about the tax already cut?", "TDS on interest you no longer earn is settled when you file the return. This page taxes the final interest at your slab."],
  ],
  "health-policy-check": [
    ["Can I trust the brochure?", "It is not the contract. The policy wording and the schedule are. The insurer must also give a short information sheet that lists the main limits."],
    ["Can an insurer refuse an old claim for something I did not mention?", "After 60 months of unbroken cover, a claim cannot be contested for non-disclosure, except for proven fraud. Before that, it can."],
    ["I just bought it. Can I return it?", "Yes. You have 30 days from receiving a policy to read it and return it, less some costs."],
    ["How fast must cashless be approved?", "The rule is within one hour of the request, and three hours for the final bill. If it is slower, note the times and complain to the insurer, then on Bima Bharosa."],
  ],
  "find-lost-money": [
    ["Does unclaimed money expire?", "No. Banks pass it to an RBI fund after 10 years and companies pass shares to a government fund after 7, but the owner or heirs can still claim it."],
    ["Should I hire an agent?", "It is not needed. The offices do not charge, and the investor fund says it does not support agents. For a large or disputed inheritance, a lawyer can help."],
    ["Does this page search for me?", "No, and it does not ask your name. It only links to the official sites. They will ask for details such as a PAN, so check the address first."],
    ["How do I avoid losing track again?", "Keep one list that a family member can find, with nominees filled in. The Family File in ArthaGuard prints one."],
  ],
  "fd-after-tax": [
    ["How is FD interest taxed in India?", "All of it is added to your income and taxed at your slab, every year, even if the bank pays you only at the end. There is no separate lower rate for holding a deposit longer."],
    ["Is TDS the final tax?", "No. The bank may deduct 10% once your interest crosses a yearly limit. That is only an advance. In the 30% slab you owe the rest when you file, and in a lower slab you may get some back."],
    ["How does this page work it out?", "Interest is compounded every quarter, as most banks do. Tax is taken at your slab plus cess. Inflation then shows what the money would still buy."],
    ["What is not counted?", "A penalty for closing early, surcharge on high incomes, the 80C benefit of a five-year tax-saver deposit under the old regime, and the senior citizen deduction."],
  ],
  "lic-policy-return": [
    ["Why is the yearly return lower than it looks?", "You pay premiums over many years, and wait years more for the payout. ₹50,000 a year for 15 years that becomes ₹14 lakh after 20 years looks like almost double. As a yearly return it is far smaller."],
    ["Which figures should I copy?", "The yearly premium, how long you pay it, the maturity year and the maturity amount. A benefit illustration shows two cases, 4% and 8%. Try both. Neither is a promise."],
    ["Is the maturity amount tax-free?", "Often, but not always. It depends on when the policy began, how the premium compares with the sum assured, and the total premium you pay in a year. The result above says which rule applies."],
    ["Should I stop a policy I already have?", "This page cannot tell you that. Leaving early usually means a deduction and always ends the life cover. Ask the insurer for the surrender value in writing first."],
  ],
  "gold-bill-check": [
    ["Is GST on making charges 3% or 5%?", "For a finished piece from a shop, it is 3% on the whole bill, making charges included. That is the tax department's own answer. The 5% rate applies when you hand over your gold and pay only for the work."],
    ["What should the bill show?", "Net gold weight, purity, the day's rate, the making charge, stones on a separate line, GST and the hallmarking charge. Stones weighed as gold are a common way to overcharge."],
    ["How do I check the hallmark?", "Look for the BIS mark, the purity (such as 22K916) and a six-character HUID code. Type the code into the BIS Care app before you pay."],
    ["What do I get back when I sell?", "Usually the value of the gold at that day's buying rate. Making charges and GST do not come back, and some shops deduct a little more. Ask for the buy-back terms in writing."],
  ],
  "no-cost-emi": [
    ["How can a bank lend for nothing?", "It does not. The seller usually takes the interest off the price, and the bank then charges it to you. What you lose is any discount that was only for paying at once."],
    ["Why is there GST at all?", "The bank still charges interest inside the EMI, and GST of 18% applies to that interest. It appears on your card statement, not at the shop."],
    ["Why is the yearly rate so high?", "You repay a little each month, so on average you borrow only about half the amount. A small extra cost on half the money for a few months is a large yearly rate."],
    ["What else can go wrong?", "A missed EMI brings card interest and a late fee. Returning the item may not refund the processing fee or the GST."],
  ],
  "credit-card-cost": [
    ["Why does the balance hardly fall?", "Most of the minimum is that month's interest and the GST on it. Only a small share goes towards what you spent."],
    ["What does 3.5% a month mean in a year?", "With GST and monthly compounding it is over 60% a year. Few other ordinary loans cost as much."],
    ["Does paying the minimum protect my credit score?", "It avoids being marked late. A balance that stays high for months can still pull the score down."],
    ["What if I cannot clear it?", "Ask the bank to convert the balance into EMIs, and compare that rate with a personal loan. Both usually cost far less than carrying the balance. Stop using the card until it is cleared."],
  ],
  "rent-or-buy": [
    ["Why not just compare rent with the EMI?", "Part of an EMI repays the loan and stays yours, while part is interest that does not. Upkeep, stamp duty and what the down payment could have earned also count."],
    ["What does the answer mean?", "It is the yearly rise in home prices at which both choices leave you equally well off. If your own guess is lower, renting is ahead on these figures."],
    ["Does staying longer change it?", "Often a lot. Stamp duty and moving costs are paid once, so a short stay makes them expensive."],
    ["Are tax benefits counted?", "No. The deduction for home loan interest on a home you live in applies only under the old regime, and it is limited."],
  ],
  "scam-check": [
    ["I have already paid. What now?", <>Call <a className="font-semibold underline underline-offset-4" href="tel:1930">1930</a> at once. The sooner the banks are told, the better the chance of stopping the money. Then file at the national cybercrime portal and tell your own bank.</>],
    ["They showed me a SEBI registration number.", "Numbers and certificates are easy to copy. Look the name up on SEBI's own site, and compare the phone number, website and payment details with what you were given."],
    ["My balance in their app is growing.", "A figure on a screen proves nothing. Many fake apps let you withdraw a little at first, so that you put in more."],
    ["Can a real adviser promise a return?", "Nobody can promise a return from shares, funds or tokens. A bank or post office deposit has a fixed rate, and its papers name the bank or the post office."],
  ],
};

export function ToolPage({ slug, today }: { slug: Slug; today: string }) {
  const page = PAGES.find((p) => p.slug === slug)!;
  return (
    <>
      <header data-theme="dark" className="bg-stage text-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6"><a href="../" className="flex items-center gap-2.5 rounded-lg" aria-label="ArthaGuard, home"><Mark /><span className="text-xl font-bold leading-none">ArthaGuard</span></a><a href="../#portfolio" className="font-medium underline underline-offset-4">Check a portfolio</a></div>
        <div className="mx-auto max-w-5xl px-4 pb-10 pt-8 sm:px-6 sm:pb-14 sm:pt-12"><h1 className="wide max-w-[18ch] text-4xl sm:text-6xl">{page.h1}</h1><p className="mt-4 max-w-[52ch] text-balance text-lg text-muted-foreground">{page.lead}</p></div>
        <div aria-hidden className="line" />
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <section aria-label={page.nav} className="rounded-2xl border bg-card p-5 shadow-lift sm:p-7">
          {slug === "fd-after-tax" ? <FdTool /> : slug === "lic-policy-return" ? <PolicyChecker settings={DEFAULT_SETTINGS} today={today} /> : slug === "gold-bill-check" ? <GoldTool /> : slug === "no-cost-emi" ? <EmiTool /> : slug === "credit-card-cost" ? <CardTool /> : slug === "rent-or-buy" ? <RentTool /> : slug === "old-or-new-regime" ? <RegimeTool /> : slug === "home-loan-prepayment" ? <LoanTools today={today} /> : slug === "fd-ladder" ? <LadderTool today={today} /> : slug === "break-fd" ? <BreakTool today={today} /> : slug === "health-policy-check" ? <HealthTool /> : slug === "find-lost-money" ? <LostTool /> : <ScamCheck />}
        </section>
        <div className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">{MORE[slug].map(([q, a]) => <section key={q}><h2 className="text-xl font-semibold">{q}</h2><p className="mt-1.5 text-muted-foreground">{a}</p></section>)}</div>
        <p className="mt-8 text-sm text-muted-foreground">{slug === "gold-bill-check" ? `GST and hallmarking charges checked in December 2026.` : slug === "home-loan-prepayment" ? "RBI rules checked in December 2026." : slug === "health-policy-check" ? "Rules checked in December 2026." : slug === "find-lost-money" ? "Addresses checked in December 2026." : `Tax rules for ${TAX_RULES.taxYear}.`} Nothing you type here is saved or sent.</p>
        <nav aria-label="More tools" className="mt-10 border-t pt-6"><h2 className="font-semibold">More free tools</h2><ul className="mt-2 flex flex-wrap gap-x-8 gap-y-2">{PAGES.filter((p) => p.slug !== slug).map((p) => <li key={p.slug}><a href={`../${p.slug}/`} className="underline decoration-slate-400 underline-offset-4">{p.nav}</a></li>)}<li><a href="../" className="underline decoration-slate-400 underline-offset-4">Check a whole portfolio</a></li></ul></nav>
      </main>
      <footer className="border-t bg-card px-4 py-3 text-center text-xs leading-snug text-muted-foreground">{DISCLAIMER} <a href="../#privacy" className="font-semibold text-foreground underline underline-offset-2">Privacy</a></footer>
    </>
  );
}
