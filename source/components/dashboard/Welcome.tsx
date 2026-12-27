"use client";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

const BARS = [30, 46, 38, 62, 52, 88, 58, 74, 96, 66, 104, 80];
const LINE = 70;

/** Bars rise, then the caution line draws across. Only the part above the line turns amber. */
function Scene() {
  return (
    <svg aria-hidden viewBox="0 0 600 120" preserveAspectRatio="none" className="h-44 w-full sm:h-60 lg:h-72">
      {BARS.map((h, i) => (
        <g key={i} style={{ transformOrigin: "0 120px", animation: `rise 0.45s ${i * 45}ms cubic-bezier(0.2,0.7,0.2,1) backwards` }}>
          <rect x={i * 50 + 5} y={120 - Math.min(h, LINE)} width="40" height={Math.min(h, LINE)} fill="var(--foreground)" opacity="0.13" />
          {h > LINE && <rect x={i * 50 + 5} y={120 - h} width="40" height={h - LINE} fill="var(--caution)" />}
        </g>
      ))}
      <g style={{ animation: "draw-x 0.48s 0.75s ease-out backwards" }}>
        <line x1="0" x2="600" y1={120 - LINE} y2={120 - LINE} stroke="var(--caution)" strokeWidth="2.500" strokeDasharray="9 6" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}

export function Welcome({ onOwn, onSample }: { onOwn(): void; onSample(): void }) {
  return (
    <main className="flex flex-1 flex-col justify-between overflow-hidden">
      <div className="mx-auto w-full max-w-7xl px-4 pt-12 sm:px-6 sm:pt-20">
        <h1 className="settle max-w-4xl text-4xl font-bold leading-[1.1] sm:text-6xl lg:text-7xl">{t("See the risks in what you already own")}</h1>
        <p className="settle mt-5 max-w-[46ch] text-lg text-muted-foreground sm:text-xl" style={{ animationDelay: "80ms" }}>{t("Bank deposits, funds, crypto, LIC and gold in one place, after tax and inflation.")}</p>
        <div className="settle mt-8 flex flex-wrap gap-3" style={{ animationDelay: "160ms" }}>
          <Button className="h-12 px-6 text-base" onClick={onOwn}>{t("Check my portfolio")}</Button>
          <Button variant="outline" className="h-12 px-6 text-base" onClick={onSample}>{t("See a sample")}</Button>
        </div>
        <p className="settle mt-4 text-sm text-muted-foreground" style={{ animationDelay: "240ms" }}>{t("Free, with no login. Your holdings stay in this browser.")}</p>
      </div>
      <div className="mt-10"><Scene /></div>
    </main>
  );
}
