"use client";
import { LoaderCircle, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { errorText, searchFunds, type FundHit } from "@/lib/marketData";

/** Finds any Indian mutual fund by name. Picking one hands its scheme code to the caller. */
export function FundSearch({ picked, onPick, action = "Compare", pickedText = "Added", closeOnPick }: { picked: readonly string[]; onPick(h: FundHit): void; action?: string; pickedText?: string; closeOnPick?: boolean }) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<{ busy: boolean; error?: string; hits?: FundHit[]; shown: number }>({ busy: false, shown: 8 });

  async function submit() {
    if (query.trim().length < 3) return setState({ busy: false, shown: 8, error: "Type at least 3 letters of the fund name." });
    setState({ busy: true, shown: 8 });
    try {
      setState({ busy: false, shown: 8, hits: await searchFunds(query) });
    } catch (err) {
      setState({ busy: false, shown: 8, error: errorText(err) });
    }
  }
  const { hits, shown } = state;
  return (
    <div>
      {/* Not a form of its own, because it also sits inside the holding form. */}
      <div role="search" className="flex max-w-xl gap-2">
        <Input aria-label="Fund name" placeholder="Fund name, such as flexi cap" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (!state.busy) void submit(); } }} />
        <Button disabled={state.busy} onClick={() => void submit()}>{state.busy ? <LoaderCircle className="animate-spin" /> : <Search />}Search</Button>
      </div>
      <div aria-live="polite">
        {state.error && <p className="mt-2 text-sm text-rose-700">{state.error}</p>}
        {hits && hits.length === 0 && <p className="mt-2 text-sm">No fund matches that name. Try fewer words.</p>}
      </div>
      {hits && hits.length > 0 && (
        <>
          <ul className="mt-3 max-w-3xl divide-y rounded-lg border">
            {hits.slice(0, shown).map((h) => (
              <li key={h.schemeCode} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 break-words">{h.schemeName}</span>
                <Button variant="outline" size="sm" disabled={picked.includes(String(h.schemeCode))} onClick={() => { onPick(h); if (closeOnPick) setState({ busy: false, shown: 8 }); }}>{picked.includes(String(h.schemeCode)) ? pickedText : action}</Button>
              </li>
            ))}
          </ul>
          {hits.length > shown && <Button variant="ghost" size="sm" className="mt-2" onClick={() => setState({ ...state, shown: shown + 20 })}>Show more ({hits.length - shown} left)</Button>}
        </>
      )}
    </div>
  );
}
