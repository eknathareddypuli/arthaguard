/** One-line meanings. The first match of each term in a text becomes tappable. */
export const GLOSSARY: Record<string, string> = {
  CAGR: "Yearly growth rate, as if the money had grown by the same share every year.",
  DICGC: "The RBI company that insures bank deposits, up to ₹5 lakh per person per bank.",
  NAV: "The price of one unit of a mutual fund, set once each working day.",
  TDS: "Tax taken out before the money reaches you. You can claim it in your tax return.",
  "exit load": "A fee some funds charge if you leave early, often 1% in the first year.",
  slab: "The income tax rate that applies to the top part of your income.",
  "surrender value": "What an insurer pays if you end a policy before it matures.",
  "sum assured": "The amount an insurance policy promises to pay on death.",
  ULIP: "An insurance policy that invests part of your premium in the market.",
  SEBI: "The regulator for shares, mutual funds and investment advisers in India.",
  IRDAI: "The regulator for insurance companies in India.",
  PFRDA: "The regulator for pension funds such as NPS.",
  EPFO: "The government body that runs the provident fund for employees.",
  "T+2": "Two working days after you place the request.",
  indexation: "Raising the purchase price for inflation before tax. It no longer applies to most gains.",
  "set off": "Using a loss on one investment to reduce the tax on another.",
  "annuity": "A pension bought with a lump sum, paid for life.",
};
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PATTERN = new RegExp(`(?<![\\w-])(${Object.keys(GLOSSARY).sort((a, b) => b.length - a.length).map(escape).join("|")})(?![\\w-])`, "g");

/** Splits text into plain parts and known terms, marking each term once. */
export function splitTerms(text: string): { text: string; term: boolean }[] {
  const seen = new Set<string>();
  return text.split(PATTERN).filter(Boolean).map((part) => {
    const term = Object.hasOwn(GLOSSARY, part) && !seen.has(part);
    if (term) seen.add(part);
    return { text: part, term };
  });
}
