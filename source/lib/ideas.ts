/** One short idea a day. It follows what the visitor owns where it can. No streaks, no score, nothing to miss. */
import type { Touch } from "./budget";
import { daysBetween } from "./dates";
import type { IsoDate } from "./types";

export interface Idea { id: string; title: string; text: string; for: Touch; href?: string; link?: string }
const i = (id: string, about: Touch, title: string, text: string, href?: string, link?: string): Idea => ({ id, for: about, title, text, ...(href ? { href, link } : {}) });

export const IDEAS: readonly Idea[] = [
  /* everyone */
  i("real", "everyone", "The return that counts", "A 7% return with 6% inflation and 30% tax is a small loss. What is left after both is the only part that is yours."),
  i("rule72", "everyone", "A quick way to picture inflation", "Divide 72 by the inflation rate. At 6%, prices double in about 12 years."),
  i("nominee", "everyone", "A nominee is not always the owner", "A nominee can usually collect the money, but a will or the succession law often decides who keeps it. The two should name the same people."),
  i("emergency", "everyone", "Ready money comes first", "Three to six months of spending within reach is the usual guide. It stops a bad month from forcing a sale at a bad price.", "#plan/ready", "Check yours"),
  i("sms", "everyone", "No bank asks for an OTP", "Not on a call, not for a refund, not to stop a fraud. Anyone who asks for one is trying to move your money.", "scam-check/", "Open Scam Check"),
  i("1930", "everyone", "The number to remember is 1930", "If money has left through a fraud, call the cybercrime helpline at once. The first hours matter most."),
  i("sebi", "everyone", "A certificate can be copied", "Registration numbers are easy to print on a fake letter. Look the name up on SEBI's own site instead of trusting the paper."),
  i("fees", "everyone", "Small yearly costs grow large", "One percentage point a year takes about a sixth of the final amount over 18 years."),
  i("order", "everyone", "The order of returns matters", "Two people with the same average return can end up far apart if one of them takes money out during the bad years."),
  i("will", "everyone", "A will can be one page", "It needs your signature and two witnesses. It does not have to be registered or on stamp paper, though registering can help if someone disputes it."),
  i("family", "everyone", "Could your family find it all?", "Accounts are often forgotten simply because nobody else knew of them. A printed list with your papers solves most of it.", "#plan/family", "Open the family file"),
  i("average", "everyone", "An average hides the bad years", "A fund that averages 12% may still have lost a third of its value on the way."),
  i("lumps", "everyone", "Yearly costs in monthly pieces", "School fees, insurance and festivals come once a year. Divided by twelve, they show what a normal month really costs."),
  i("guarantee", "everyone", "Who stands behind the word", "When something is called guaranteed, ask who pays if it goes wrong. A government, an insured bank and a private company are three different answers."),
  i("one", "everyone", "One reading a month is plenty", "Prices move every day, but plans do not. Looking less often makes it easier to leave a sound plan alone."),
  i("form168", "everyone", "The tax office already knows", "Form 168, once called 26AS, lists the interest, dividends and TDS reported against your PAN. It helps to read it before you file."),
  i("health", "everyone", "One hospital stay can undo years", "Health cover protects savings more than any return does. Cover from an employer usually ends with the job."),
  i("spread", "everyone", "Many names, one risk", "Ten funds that own the same companies fall together. What counts is how different they are.", "#flags", "See your spread score"),
  /* deposits */
  i("fd-tax", "deposits", "FD tax does not wait for maturity", "Interest is taxed each year as it builds up, even when the bank pays it only at the end.", "fd-after-tax/", "Try your FD"),
  i("fd-tds", "deposits", "TDS is not the whole tax", "A bank may cut 10%, but a person in the 30% slab still owes the rest."),
  i("fd-ins", "deposits", "₹5 lakh, interest included", "Deposit insurance adds up every account you have at one bank. Two branches of the same bank count as one."),
  i("fd-joint", "deposits", "Joint accounts are insured separately", "A deposit in your own name and one held jointly count as different depositors for the insurance limit."),
  i("fd-auto", "deposits", "Watch the automatic renewal", "Many deposits renew by themselves at that day's rate and for the same term. The choice has to be made before the maturity date.", "#plan/events", "See what matures"),
  i("fd-break", "deposits", "What breaking an FD costs", "Banks usually pay the rate for the time it actually ran, less about one point."),
  i("fd-ladder", "deposits", "Several small deposits", "Four deposits that end in different years mean one is never far from maturity, and only one has to be broken in a hurry."),
  i("fd-121", "deposits", "When no tax is due at all", "People whose total tax is nil can give the bank Form 121 so that it does not cut TDS. It took the place of Forms 15G and 15H."),
  i("sav", "deposits", "Idle balance is the quiet cost", "A large sum in a savings account at 2.5% loses about 3.3% of its buying power a year at 6% inflation."),
  /* government schemes */
  i("ppf5", "government schemes", "Before the 5th of the month", "PPF interest is worked out on the lowest balance between the 5th and the end of the month. A deposit made on the 6th earns nothing for that month."),
  i("ppf15", "government schemes", "A PPF account can go on", "After 15 years it can be extended five years at a time, with or without new deposits."),
  i("ppfloan", "government schemes", "PPF money before the end", "Part of the balance can be taken out from the seventh year."),
  i("scss", "government schemes", "SCSS pays every quarter", "The money arrives on the first working day of April, July, October and January. It is taxed at your slab."),
  i("nscint", "government schemes", "NSC interest you cannot see", "It is not paid until the end, yet it counts as income every year."),
  i("ssyage", "government schemes", "Sukanya runs for 21 years", "Deposits are needed only for the first 15. The balance keeps earning until the end."),
  i("qrate", "government schemes", "Rates are set each quarter", "New small savings rates come around the end of March, June, September and December. PPF and Sukanya follow the new rate, while an NSC keeps the one it began with."),
  /* funds */
  i("direct", "funds", "Two prices for the same fund", "A regular plan pays a distributor out of your money each day, and a direct plan does not. Both hold the same shares.", "#explore/fundcheck", "Check a fund"),
  i("navlow", "funds", "A low NAV is not cheap", "₹10 and ₹500 a unit grow by the same percentage if the funds own the same things."),
  i("sipdate", "funds", "Each instalment has its own birthday", "The one-year mark for lower tax is counted separately for every SIP instalment."),
  i("rolling", "funds", "Ask for every three years, not the last three", "One start date can flatter any fund. Looking at all of them shows how often it disappointed.", "#explore/fundcheck", "See rolling returns"),
  i("exempt", "funds", "₹1.25 lakh a year", "Long-term gains on shares and equity funds are tax-free up to this amount each tax year. What is not used does not carry forward."),
  i("idcw", "funds", "A payout is your own money", "When a fund pays out under an IDCW plan, its NAV drops by the same amount, and the payout is taxed at your slab."),
  i("debt23", "funds", "Debt funds changed in 2023", "Units bought from 1 April 2023 are taxed at your slab, however long you keep them."),
  i("fall", "funds", "A 50% fall needs a 100% rise", "That is why the deepest fall says as much about a fund as its best year.", "#explore/fundcheck", "See a fund's bad days"),
  /* shares */
  i("onecompany", "shares", "One company can go to zero", "A broad Indian index has never done that, but single companies do. Ten percent in one name is a common line of caution."),
  i("employer", "shares", "Salary and savings in one place", "Shares in your own employer fall at the very time the job is least safe."),
  i("fno", "shares", "What SEBI found about F&O", "In its study of three years to March 2024, more than nine in ten individual traders lost money in futures and options."),
  i("dividend", "shares", "Dividends are taxed at your slab", "They are added to your income, unlike a long-term gain on the same share."),
  i("tip", "shares", "A free tip has a seller", "Groups that push a small share often own it already, and need buyers in order to get out."),
  /* crypto */
  i("vda", "crypto", "Crypto losses stay where they are", "A loss on one token cannot be set against a gain on another, and it cannot be carried to next year."),
  i("tds1", "crypto", "The 1% can be claimed back", "TDS on a crypto sale is a credit in your tax return, not an extra cost, if you report the sale."),
  i("stable", "crypto", "Stable is a name, not a promise", "A coin tied to the dollar depends on whoever holds the dollars behind it."),
  i("keys", "crypto", "Lost keys have no helpline", "Money in your own wallet is safe from an exchange failing, but nobody can restore a lost recovery phrase."),
  /* gold */
  i("making", "gold", "Making charges do not come back", "A shop that buys a chain back pays for the gold. The making charge and GST are gone the day you pay them.", "gold-bill-check/", "Check a gold bill"),
  i("huid", "gold", "Six characters to look for", "Hallmarked jewellery carries a HUID code. You can look it up in the BIS Care app before paying."),
  i("carat", "gold", "What 22 carat means", "22 parts in 24 are gold, which is 91.6%. An 18 carat piece holds 75%."),
  i("goldstill", "gold", "Gold can stand still for years", "It has had long stretches with no gain at all, and it pays no interest while you wait."),
  /* insurance */
  i("endow", "insurance", "The big number at the end", "₹50,000 a year for 15 years that becomes ₹14 lakh after 20 is about 5% a year.", "lic-policy-return/", "Work out yours"),
  i("cover10", "insurance", "Cover and saving are two jobs", "A savings policy often carries life cover of only ten times the yearly premium. A family may need many years of spending.", "#plan/ready", "Open Cover Check"),
  i("freelook", "insurance", "Thirty days to change your mind", "A new policy can be returned within 30 days of getting it, for a refund less small charges."),
  i("truth", "insurance", "Tell the insurer everything", "A claim can be refused over an illness that was left out of the form. It is better written down than explained later."),
  /* retirement */
  i("uan", "retirement", "Old PF accounts wait quietly", "When you change jobs, the old balance should be transferred to the new account. Otherwise it is easy to lose track of."),
  i("epfname", "retirement", "Check the name on your PF", "A spelling that differs from Aadhaar can hold up a claim for months. It is easier to correct while you are still employed."),
  i("longlife", "retirement", "Plan for the longer life", "One partner of a couple may well live past 90. Money that lasts to 80 leaves ten years open.", "#plan/retire", "Open Retirement Check"),
  /* home loan */
  i("early", "home loan", "The first years are mostly interest", "On a 20-year loan at 9%, more than 80% of the first EMI is interest. That is why extra money helps most early on.", "#plan/loans/prepay", "Open the calculator"),
  i("tenure", "home loan", "When rates rise, the end date moves", "Banks often keep the EMI the same and add months instead. The end date on your statement shows it."),
];

const EPOCH = "2026-01-01";
/** Ideas about what the visitor owns and general ones take turns. The same day always gives the same idea. */
export function ideaFor(day: IsoDate, owns: ReadonlySet<Touch>): Idea {
  const n = Math.max(0, daysBetween(EPOCH, day));
  const general = IDEAS.filter((x) => x.for === "everyone");
  const own = IDEAS.filter((x) => x.for !== "everyone" && owns.has(x.for));
  const other = IDEAS.filter((x) => x.for !== "everyone" && !owns.has(x.for));
  const from = n % 2 === 0 ? (own.length ? own : other) : general;
  // A fixed stride visits every idea before one repeats, without neighbours on the same subject.
  const k = Math.floor(n / 2);
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let stride = 7;
  while (gcd(stride, from.length) !== 1) stride += 2;
  return from[(k * stride) % from.length];
}
