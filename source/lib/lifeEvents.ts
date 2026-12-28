/** Checklists for the days when money papers change. Tasks, not advice on what to buy. */
export interface EventTask { id: string; title: string; why: string; href?: string }
export interface LifeEvent { id: string; name: string; intro: string; tasks: EventTask[] }
const t = (id: string, title: string, why: string, href?: string): EventTask => ({ id, title, why, ...(href ? { href } : {}) });

export const LIFE_EVENTS: readonly LifeEvent[] = [
  { id: "job", name: "New job", intro: "Most of this takes one evening, and it is easier in the first month.", tasks: [
    t("pf", "Transfer the old PF balance", "Give the new employer the same UAN, then ask for the transfer on the EPFO site. Two accounts are easy to lose track of."),
    t("exit", "Check that the old employer marked your exit date", "Without it, a PF transfer or claim gets stuck."),
    t("salary", "Tell the new employer about this year's earlier salary", "Otherwise both cut too little tax, and the rest falls due when you file.", "#plan/tax"),
    t("health", "Find out when the new health cover starts", "The old one usually ends on your last day. A gap of a few weeks is common."),
    t("account", "List what the old salary account paid", "SIPs, EMIs and insurance may still draw on it. Such accounts can start charging for a low balance."),
    t("stock", "Note the dates on any company shares", "Options often lapse within weeks of leaving."),
    t("nominee", "Fill in nominees again", "PF, gratuity and group insurance forms start blank at each employer.", "#plan/family"),
  ] },
  { id: "married", name: "Got married", intro: "Two sets of papers now need to agree with each other.", tasks: [
    t("nominee", "Update nominees everywhere", "Banks, funds, PF, insurance and demat each have their own form. PF nominations made before marriage stop being valid."),
    t("health", "Add your spouse to the health cover", "Employers usually allow this only within a set number of days of the wedding."),
    t("share", "Show each other what exists", "Accounts, loans, policies and regular payments to parents.", "#plan/family"),
    t("cover", "Look at life cover again", "Someone may now depend on your income.", "#plan/ready"),
    t("name", "Change the name in one order", "Aadhaar first, then PAN, then bank and the rest. Mismatched names hold up refunds and claims."),
    t("ready", "Work out ready money for two", "The number of months changes when spending does.", "#plan/ready"),
    t("will", "Write or update a will", "One page each is enough to start."),
  ] },
  { id: "baby", name: "Had a baby", intro: "Only the first two have a deadline. The rest can wait for a quieter week.", tasks: [
    t("birth", "Register the birth within 21 days", "After that it needs a late fee and more papers. Nearly everything else asks for the certificate."),
    t("health", "Add the baby to the health cover", "Insurers and employers set a time limit, often 30 to 90 days."),
    t("cover", "Look at life cover again", "There are now many more years to provide for.", "#plan/ready"),
    t("spend", "Note a new normal month", "Spending changes, so the emergency months do too.", "#month"),
    t("goal", "Put a rough date and cost on school and college", "Costs in today's prices are enough.", "#plan/goals"),
    t("ssy", "Know the age limit on Sukanya", "It is for girls only, and an account can be opened until she turns 10."),
    t("guardian", "Name a guardian in the will", "Without one, a court may have to choose."),
  ] },
  { id: "home", name: "Bought a home", intro: "The papers from this month are the ones you will need when you sell.", tasks: [
    t("papers", "Keep every bill and the registered deed", "Purchase price, stamp duty and later improvements all lower the tax when you sell."),
    t("loan", "Add the loan here", "Your net worth stays honest, and the end date is easy to see.", "#plan/loans"),
    t("originals", "Get a list of the originals the bank holds", "It must return them within 30 days of the last payment."),
    t("insure", "Ask what the loan's insurance covers", "Lenders often add a policy. Find out whether it is optional, what it costs and who is covered."),
    t("ready", "Build ready money back up", "A down payment often empties it.", "#plan/ready"),
    t("cover", "Check that life cover clears the loan", "So that the family can keep the home.", "#plan/ready"),
    t("names", "Change the electricity, water and property tax names", "Bills in an old owner's name cause trouble at the next sale."),
  ] },
  { id: "parent", name: "Lost a parent", intro: "We are sorry. Very little of this is urgent. Take it slowly, and let someone help with the forms.", tasks: [
    t("certificate", "Ask for several copies of the death certificate", "Ten is not too many. Most offices keep one."),
    t("pension", "Tell the bank that pays the pension", "Pension paid after the date has to be returned. A surviving spouse may be entitled to family pension."),
    t("insurance", "Look for policies, including those with cards and accounts", "Some bank accounts, cards and jobs carry cover that nobody mentions."),
    t("bank", "Take the claim forms from each bank", "With a nominee, a bank should settle within 15 days of getting complete papers."),
    t("find", "Search for forgotten accounts", "Old deposits, shares, policies and PF each have an official search. All of them are free.", "find-lost-money/"),
    t("loans", "Do not pay their loans from your own money yet", "Heirs usually answer only for what they inherit. Ask for the terms in writing first."),
    t("other", "Look after the parent who remains", "Their nominees, access to money and health cover may all have rested on one person."),
    t("tax", "File the last tax return", "A legal heir files it for the part of the year they lived. There is time for this."),
    t("care", "Be careful with callers", "Fraudsters read obituaries. No insurer or bank asks for a fee or an OTP to release money.", "scam-check/"),
  ] },
];
