/** Writes the caution cards from the figures. Plain rules: the same portfolio always gives the same text. */
import { formatInr, formatPct } from "./format";
import { RISK_THRESHOLDS } from "./taxRules";
import type { CautionCard, FlagId, PortfolioMetrics, RiskFlag } from "./types";

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

export function ruleCard(flag: RiskFlag, m: PortfolioMetrics): CautionCard {
  const p = (n: number) => formatPct(n);
  const body: Record<FlagId, Omit<CautionCard, "flagId" | "severity">> = {
    cryptoVolatility: {
      title: `Crypto is ${p(m.cryptoAllocationPct)} of the portfolio`,
      cautionExplanation: `That is above the ${RISK_THRESHOLDS.cryptoAllocationPct}% caution line. Token prices can halve within weeks, and no regulator or insurance scheme covers the loss. At this weight, a fall in crypto shows up clearly in total net worth.`,
      taxAndLiquidityNote: `Gains are taxed at a flat 30%, about ${formatInr(m.cryptoTaxIfSoldInr)} at today's prices, and 1% TDS (${formatInr(m.cryptoTdsIfSoldInr)}) is withheld on a sale. Losses, ${formatInr(m.cryptoUnrealisedLossInr)} on paper today, cannot be set off against any income, including gains on other tokens.`,
      questionsToConsider: ["How would a 50% fall in this bucket affect plans for the next two years?", "Does this weight reflect a deliberate choice, or did price moves create it?"],
    },
    liquidityCrunch: {
      title: `Only ${p(m.liquidEmergencyPct)} is ready for an emergency`,
      cautionExplanation: `The caution line is ${RISK_THRESHOLDS.liquidEmergencyPct}%. This counts savings, debt funds and deposits maturing within 30 days. Equity funds and crypto are left out because their price may be down on the day the money is needed.`,
      taxAndLiquidityNote: `${p(m.lockedPct)} of the portfolio is locked till maturity. Breaking a deposit early usually costs a rate penalty, and PPF allows only limited withdrawals before 15 years.`,
      questionsToConsider: ["How many months of household expenses would the ready portion cover?", "Which holding would be reached for first in an emergency, and what would that cost?"],
    },
    concentration: {
      title: `One holding is ${p(m.singleAssetConcentrationPct)} of the total`,
      cautionExplanation: `That is above the ${RISK_THRESHOLDS.singleAssetConcentrationPct}% caution line. When one holding is this large, its result largely decides the result of the whole portfolio.`,
      taxAndLiquidityNote: "A large single position is also harder to exit in stages: gains, exit loads and lock-ins fall on one holding in one tax year.",
      questionsToConsider: ["What would happen to overall plans if this one holding lost a third of its value?", "Is the size of this position intentional?"],
    },
    inflationErosion: {
      title: "Deposits are losing to inflation after tax",
      cautionExplanation: `Fixed and recurring deposits earn ${p(m.fdPreTaxYieldPct ?? 0)} before tax and ${p(m.fdPostTaxYieldPct ?? 0)} after tax. With inflation assumed at ${p(m.inflationPct)}, purchasing power changes by ${p(m.fdPostTaxRealReturn ?? 0)} a year.`,
      taxAndLiquidityNote: `Deposit interest is taxed at the ${p(m.taxSlabPct)} income slab every year as it accrues, not only at maturity.`,
      questionsToConsider: ["Is this money meant for safety and known dates, or for long-term growth?", "How does the picture change if inflation turns out 1 point higher or lower?"],
    },
    uninsuredDeposits: {
      title: `${formatInr(m.uninsuredDepositsInr)} sits above the deposit insurance limit`,
      cautionExplanation: "DICGC insures up to ₹5 lakh per depositor per bank, counting principal and interest together across all accounts at that bank. The amount above that is not insured if the bank fails.",
      taxAndLiquidityNote: "Accrued interest counts towards the ₹5 lakh limit, so a deposit that started below it can cross it before maturity.",
      questionsToConsider: ["Were all accounts at the same bank counted together when these deposits were opened?", "How comfortable is the household with an uninsured portion at one bank?"],
    },
    fundOverlap: {
      title: `${m.overlappingFundCount} equity funds may hold the same companies`,
      cautionExplanation: "Funds in the same category, and large cap and flexi cap funds together, often own many of the same large companies. Several funds can then behave like one. This is based on category, not on actual fund holdings.",
      taxAndLiquidityNote: `${p(m.equityShortTermPct)} of the equity funds are still in the 12-month short-term window, where gains are taxed at 20% and an exit load may apply. After that it is 12.5% on gains above ₹1.25 lakh a year.`,
      questionsToConsider: ["What does each fund add that the others do not?", "How much do the latest portfolio disclosures of these funds have in common?"],
    },
  };
  return { flagId: flag.id, severity: flag.severity, ...body[flag.id] };
}

export function ruleCards(flags: readonly RiskFlag[], m: PortfolioMetrics): CautionCard[] {
  const on = flags.filter((f) => f.triggered).sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  if (on.length) return on.map((f) => ruleCard(f, m));
  if (m.totalValueInr <= 0) return [];
  return [{
    flagId: "none",
    severity: "low",
    title: "No caution line is crossed today",
    cautionExplanation: `Crypto is ${formatPct(m.cryptoAllocationPct)}, emergency money is ${formatPct(m.liquidEmergencyPct)} and the largest holding is ${formatPct(m.singleAssetConcentrationPct)} of the total. These checks are simple thresholds, so they do not cover every risk.`,
    taxAndLiquidityNote: `After tax and ${formatPct(m.inflationPct)} inflation, the blended return so far is ${formatPct(m.realReturnPct)}. ${formatPct(m.lockedPct)} is locked till maturity.`,
    questionsToConsider: ["Which of these numbers would change most after a bad year in markets?", "Has anything in life changed since these holdings were chosen?"],
  }];
}
