"use client";
import { CircleAlert } from "lucide-react";
import { exampleInr, formatPct } from "@/lib/format";
import { EXAMPLE, melt, MELT_KINDS, type MeltKind } from "@/lib/melt";
import { cn } from "@/lib/utils";

/** The break-even line sits at the same height for every example, so only the money moves. */
const ZERO = 68;

interface Props { kind: MeltKind; amount: number; rate: number; onKind(k: MeltKind): void; onAmount(n: number): void; onRate(n: number): void }

export function MeltPanel({ kind, amount, rate, onKind, onAmount, onRate }: Props) {
  const m = melt(kind, amount, rate);
  const top = Math.max(9, rate * 1.12, -m.real / 0.36);
  const h = (v: number) => (Math.abs(v) / top) * (ZERO - 9);
  const columns = [
    { label: "It says", v: m.says, note: "before tax" },
    { label: "After tax", v: m.afterTax, note: kind.taxShort },
    { label: "Really yours", v: m.real, note: `prices up ${EXAMPLE.inflationPct}%` },
  ];
  const slider = (id: string, label: string, shown: string, p: { min: number; max: number; step: number; value: number }, set: (n: number) => void) => (
    <div>
      <div className="flex justify-between gap-3 text-sm"><label htmlFor={id} className="text-muted-foreground">{label}</label><output htmlFor={id} className="num font-semibold">{shown}</output></div>
      <input id={id} type="range" aria-valuetext={shown} className="mt-1 h-7 w-full accent-[var(--caution)]" {...p} onChange={(e) => set(Number(e.target.value))} />
    </div>
  );
  return (
    <div className="relative rounded-3xl border bg-[#122550] p-4 shadow-[0_40px_80px_-32px_rgb(0_0_0/0.75)] sm:p-6">
      <fieldset>
        <legend className="sr-only">Try an example</legend>
        <div className="flex flex-wrap gap-1.5">
          {MELT_KINDS.map((k) => (
            <label key={k.id} className={cn("cursor-pointer rounded-full px-3.5 py-1.5 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring", k.id === kind.id ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              <input type="radio" name="melt" className="sr-only" checked={k.id === kind.id} onChange={() => onKind(k)} />{k.tab}
            </label>
          ))}
        </div>
      </fieldset>

      <div key={kind.id} aria-hidden className="relative mt-5 h-60 sm:h-72">
        {/* The caution line runs on past the panel to the edge of the screen. */}
        <span className="line absolute left-0 w-full xl:w-[50vw]" style={{ top: `${ZERO}%` }} />
        <div className="absolute inset-0 grid grid-cols-3 gap-3 sm:gap-6">
          {columns.map((c, i) => {
            const below = c.v < 0;
            const size = h(c.v);
            return (
              <div key={c.label} className="relative">
                {i > 0 && <span className="absolute inset-x-[14%] rounded-t-lg border border-b-0 border-dashed border-input" style={{ bottom: `${100 - ZERO}%`, height: `${h(m.says)}%` }} />}
                <span className="absolute inset-x-[14%] rounded-t-lg data-[below]:rounded-b-lg data-[below]:rounded-t-none" data-below={below || undefined}
                  style={{ [below ? "top" : "bottom"]: `${below ? ZERO : 100 - ZERO}%`, height: `${size}%`, transformOrigin: below ? "top" : "bottom", background: below ? "var(--color-rose-600)" : i === 2 ? "var(--color-emerald-600)" : "var(--kept)", opacity: i === 0 ? 1 : i === 1 ? 0.78 : 1, animation: `grow-up 0.42s ${i * 380}ms cubic-bezier(0.2,0.7,0.2,1) backwards`, transition: "height 0.2s" }} />
                <span className={cn("wide num absolute inset-x-0 text-center text-xl sm:text-3xl", below && "text-rose-700")}
                  style={below ? { top: `calc(${ZERO + size}% + 6px)` } : { bottom: `calc(${100 - ZERO + size}% + 6px)` }}>{formatPct(c.v, 1, i === 2)}</span>
              </div>
            );
          })}
        </div>
      </div>
      <dl className="num grid grid-cols-3 gap-3 text-center text-sm sm:gap-6">
        {columns.map((c) => <div key={c.label}><dt className="font-semibold">{c.label}</dt><dd className="text-muted-foreground"><span className="sr-only">{formatPct(c.v, 1, true)}, </span>{c.note}</dd></div>)}
      </dl>

      <div className="mt-5 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {slider("melt-amount", "Amount", exampleInr(amount), { min: 50_000, max: 5_000_000, step: 50_000, value: amount }, onAmount)}
        {slider("melt-rate", "Yearly return to test", formatPct(rate), { min: 0, max: 30, step: 0.5, value: rate }, onRate)}
      </div>
      <p aria-live="polite" className="num mt-4 border-t pt-4">
        You earn {exampleInr(m.earned)}. {m.tax > 0.5 ? `Tax takes ${exampleInr(m.tax)}` : "Tax takes nothing"}, and rising prices take {exampleInr(m.prices)}. <strong className="font-semibold">{Math.abs(m.left) < 0.5 ? "You end where you began." : m.left < 0 ? `You are ${exampleInr(-m.left)} worse off.` : `You are ${exampleInr(m.left)} better off.`}</strong>
      </p>
      <p className="mt-3 text-sm text-muted-foreground">{kind.taxNote}</p>
      <p className="mt-1.5 flex items-start gap-2 text-sm text-amber-900"><CircleAlert aria-hidden className="mt-[3px] size-4 shrink-0" />{kind.caution}</p>
      <p className="mt-3 text-xs text-muted-foreground">An example over one year, not a forecast. Cess is left out.</p>
    </div>
  );
}
