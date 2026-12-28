"use client";
import { Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { contactEmail, deleteMyData, PRIVACY_UPDATED_ON } from "@/lib/privacy";

const SENT: [string, string, string][] = [
  ["CoinGecko", "Names of the tokens you hold. Everyone's browser also asks for Bitcoin, Ethereum and Tether.", "Token prices"],
  ["mfapi.in", "AMFI codes of the funds you hold or compare, and what you type in a fund search. When you import a fund statement, the names of the funds in it, to find their codes. Never your amounts, units or dates.", "Fund NAVs"],
  ["xaus.com", "Nothing about you. Everyone's browser asks the same question.", "Gold price"],
  ["frankfurter.dev", "Nothing about you. Everyone's browser asks the same question.", "Dollar rate"],
  ["GitHub and Cloudflare", "Nothing you type. They deliver this website to your browser.", "The site itself"],
];

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t py-7"><h2 className="text-xl font-semibold">{title}</h2><div className="mt-2 max-w-[68ch] space-y-3">{children}</div></section>
);

export function PrivacyPage({ deleted }: { deleted: boolean }) {
  const [step, setStep] = useState<"idle" | "sure" | "busy" | "failed">("idle");
  const email = contactEmail();
  const remove = async () => {
    setStep("busy");
    try {
      await deleteMyData();
      // Load afresh, so nothing still in memory can be saved again.
      window.location.hash = "privacy/deleted";
      window.location.reload();
    } catch { setStep("failed"); }
  };
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="wide text-4xl sm:text-5xl">Privacy</h1>
      <p className="mt-4 max-w-[58ch] text-lg text-muted-foreground">Your amounts stay in this browser. Only token names, fund codes and fund searches are sent, to fetch prices.</p>
      <p className="mt-2 text-sm text-muted-foreground">Last updated on {formatDate(PRIVACY_UPDATED_ON)}</p>
      {deleted && <p role="status" className="mt-6 flex items-start gap-2 rounded-xl bg-emerald-100 p-4 text-emerald-900"><Check aria-hidden className="mt-1 size-4 shrink-0" />Your ArthaGuard data was deleted from this browser.</p>}

      <div className="mt-8">
        <Part title="What is saved in this browser">
          <ul className="list-disc space-y-1.5 pl-5 marker:text-slate-400">
            <li>The holdings, loans and goals you add, with their amounts and dates, and whose they are</li>
            <li>Your tax slab, any slab you set for family, inflation and monthly spending</li>
            <li>Your monthly spending figures, ticks on lists, and what you decided about each caution</li>
            <li>The date and total of your last visit, so the site can say what changed since</li>
            <li>What you type under Plan: life cover, retirement, your chosen mix, advance tax and where your papers are</li>
            <li>The sales you note: name, dates, cost, amount received and TDS</li>
            <li>One record a month of your totals, so you can compare then and now</li>
            <li>Your language, day or night view, and whether amounts are hidden</li>
            <li>The last prices, and a copy of the site so it opens offline</li>
          </ul>
          <p>All of it stays on this device. Anyone who can use this browser can see it. Clearing your browser data removes it.</p>
        </Part>

        <Part title="What is sent, and to whom">
          <p>Your browser contacts these services directly. None of them gets an amount from ArthaGuard. Like any website, each can see your IP address and when you asked.</p>
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="What is sent, and to whom">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b text-muted-foreground"><th scope="col" className="py-2 pr-5 font-medium">Service</th><th scope="col" className="py-2 pr-5 font-medium">What it receives</th><th scope="col" className="hidden py-2 font-medium sm:table-cell">What it is for</th></tr></thead>
              <tbody className="divide-y">{SENT.map(([a, b, c]) => <tr key={a} className="align-top"><th scope="row" className="py-2.5 pr-5 font-semibold">{a}</th><td className="py-2.5 pr-5">{b}</td><td className="hidden whitespace-nowrap py-2.5 sm:table-cell">{c}</td></tr>)}</tbody>
            </table>
          </div>
          <p>These services have their own privacy policies.</p>
        </Part>

        <Part title="What ArthaGuard does not do">
          <ul className="list-disc space-y-1.5 pl-5 marker:text-slate-400">
            <li>Ask for a PAN, phone number or account number. It refuses names that look like one.</li>
            <li>Set cookies, count visits or show adverts. Cloudflare may set a cookie of its own to keep the site safe from attacks.</li>
            <li>Keep your holdings on a server. There is none that could receive them.</li>
          </ul>
        </Part>

        <Part title="Files you save">
          <p>Export, Backup, Save report, the CA Pack and the tax CSV files are made on your device. They contain your figures, so take care where you share them. The calendar file holds names and dates but no amounts. Your calendar app may copy it to its own server.</p><p>Import reads a file in this browser and does not upload it. From a fund statement, only fund names, ISINs, dates, amounts and units are kept, and its password is used once and not saved. From a broker's file, only the share name, number, prices and sector are kept. Your name, PAN, folio, client ID and contact details in either file are not.</p>
        </Part>

        <Part title="Delete my data">
          <p>This removes your holdings, loans, goals, monthly records, settings, saved prices and the offline copy from this browser. It cannot be undone. Files you exported are not touched.</p>
          {step === "idle" || step === "failed" ? <Button variant="outline" onClick={() => setStep("sure")}>Delete my data</Button> : (
            <div role="group" aria-label="Confirm deletion" className="rounded-xl border border-rose-600 p-4">
              <p className="font-semibold">Delete everything ArthaGuard saved here?</p>
              <p className="mt-1 text-sm text-muted-foreground">Close any other ArthaGuard tabs first. Export a copy if you may need it later.</p>
              <div className="mt-3 flex flex-wrap gap-2"><Button autoFocus variant="outline" disabled={step === "busy"} onClick={() => setStep("idle")}>Keep my data</Button><Button disabled={step === "busy"} className="bg-rose-700 text-card hover:bg-rose-900" onClick={() => void remove()}>Delete for good</Button></div>
            </div>
          )}
          {step === "failed" && <p role="alert" className="text-rose-700">This browser did not allow it. Clear the data for arthaguard.eknathalabs.com in your browser settings instead.</p>}
          <p className="text-sm text-muted-foreground">While the page is open it saves public prices and an offline copy again. Neither holds anything of yours.</p>
        </Part>

        {email && <Part title="Contact"><p>Questions about privacy: <a className="underline underline-offset-4" href={`mailto:${email}`}>{email}</a></p></Part>}
      </div>
    </main>
  );
}
