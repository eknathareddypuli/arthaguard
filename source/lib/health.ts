/** Questions to put to one's own health policy. No insurer or plan is named, and nothing is ranked. Rules checked 28 December 2026 (IRDAI). */
export type Mark = "good" | "watch" | "weak";
export interface HealthQuestion { id: string; ask: string; where: string; options: readonly { text: string; mark: Mark; why: string }[] }
const o = (text: string, mark: Mark, why: string) => ({ text, mark, why });
export const HEALTH: readonly HealthQuestion[] = [
  { id: "own", ask: "Whose policy is it?", where: "The first page, under policyholder", options: [
    o("My own, bought by me", "good", "It stays with you if the job goes."),
    o("Both my own and my employer's", "good", "The employer's cover can be used first, and your own stays if the job goes."),
    o("Only my employer's", "weak", "It normally ends with the job, often at an age when a new policy is hardest to get.")] },
  { id: "room", ask: "Is there a limit on room rent?", where: "Search the document for “room rent”", options: [
    o("No limit", "good", "The choice of room does not shrink the claim."),
    o("A single private room", "watch", "Usually fine, but a deluxe room or a costly hospital can still cross it."),
    o("A set amount, or a % of the cover", "weak", "A dearer room cuts more than the rent. See the sum below.")] },
  { id: "copay", ask: "Must you pay a share of every bill (co-payment)?", where: "Search for “co-payment” or “co-pay”", options: [
    o("No", "good", "The insurer pays the whole admissible bill, up to the cover."),
    o("Only after a certain age, or in some cities", "watch", "Note the age or city. The share applies to each claim from then on."),
    o("Yes, always", "weak", "On a ₹5 lakh bill, a 20% share is ₹1 lakh from your pocket.")] },
  { id: "sub", ask: "Are some illnesses capped at a lower amount?", where: "Look for “sub-limits”, often cataract, knee or heart", options: [
    o("No caps", "good", "The whole cover is open to any covered illness."),
    o("On a few small treatments", "watch", "Compare those caps with a hospital's real price near you."),
    o("On major treatments", "weak", "The cover on the first page may not be what you get for the costly ones.")] },
  { id: "ped", ask: "Is the wait for illnesses you already had over?", where: "Look for “pre-existing diseases”", options: [
    o("Over, or I had none", "good", "Nothing here to wait for."),
    o("Under 2 years left", "watch", "Until then, claims for those illnesses can be refused."),
    o("2 years or more left", "weak", "By rule the wait cannot be longer than 3 years. Until then, claims for those illnesses can be refused.")] },
  { id: "told", ask: "Did you tell the insurer about every illness and habit?", where: "The proposal form, attached to the policy", options: [
    o("Yes, all of it", "good", "This is the most common ground for a refused claim, and you have ruled it out."),
    o("Not sure", "watch", "Read the proposal form. An agent may have filled it in for you."),
    o("Something was left out", "weak", "Write to the insurer and correct it. After 5 years of unbroken cover, only proven fraud can be held against you.")] },
  { id: "size", ask: "Would the cover pay for a serious illness in your city?", where: "The sum insured, on the first page", options: [
    o("Yes, I asked a hospital for its price", "good", "A real price is better than any rule of thumb."),
    o("Probably", "watch", "Ask one hospital near you what a heart operation or cancer treatment costs."),
    o("No, or I do not know", "weak", "A bill above the cover is yours in full.")] },
  { id: "restore", ask: "Is the cover refilled if one claim uses it up?", where: "Look for “restoration” or “recharge”", options: [
    o("Yes, for any illness", "good", "A second hospital stay in the year is still covered."),
    o("Yes, but not for the same illness", "watch", "It helps the rest of the family more than the person who is ill."),
    o("No", "watch", "One large claim can leave the family without cover until renewal.")] },
  { id: "consume", ask: "Does it pay for gloves, masks and other consumables?", where: "Look for “non-payable items”, or an add-on for them", options: [
    o("Yes", "good", "These can be a real part of a long stay."),
    o("No, or not sure", "watch", "Expect some of each bill to be yours, even with full cover.")] },
  { id: "near", ask: "Is a good hospital near you in the cashless network?", where: "The insurer's website lists them by city", options: [
    o("Yes, I checked this year", "good", "Lists change, so check again at each renewal."),
    o("I have not checked", "watch", "Outside the network you may have to pay first and claim later.")] },
];
export type Answers = Readonly<Record<string, number>>;
export function judge(a: Answers) {
  const done = HEALTH.flatMap((q) => (a[q.id] === undefined ? [] : [{ q, o: q.options[a[q.id]] }]));
  const of = (m: Mark) => done.filter((x) => x.o.mark === m);
  return { done: done.length, weak: of("weak"), watch: of("watch"), good: of("good") };
}
/** A room above the limit cuts the linked charges in the same proportion. Medicines, implants, tests and ICU must be left out of the cut. */
export function roomCut(i: { limit: number; room: number; days: number; linked: number; spared: number }) {
  const share = i.room > i.limit ? i.limit / i.room : 1;
  const bill = i.room * i.days + i.linked + i.spared;
  const paid = Math.min(i.room, i.limit) * i.days + i.linked * share + i.spared;
  return { bill, paid, you: bill - paid, rentGap: Math.max(0, i.room - i.limit) * i.days, share };
}
