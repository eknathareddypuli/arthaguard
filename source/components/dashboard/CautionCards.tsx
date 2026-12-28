"use client";
import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/badge";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { ruleCards } from "@/lib/cautionRules";
import { t, type Key } from "@/lib/i18n";
import type { CautionCard, PortfolioAnalysis, Severity } from "@/lib/types";
import { Rich } from "./Rich";

const SEVERITY: Record<Severity, { label: Key; tone: Tone; Icon: typeof Info; edge: string }> = {
  high: { label: "High caution", tone: "bad", Icon: TriangleAlert, edge: "border-rose-300" },
  medium: { label: "Medium caution", tone: "warn", Icon: CircleAlert, edge: "border-amber-300" },
  low: { label: "Worth knowing", tone: "neutral", Icon: Info, edge: "" },
};

export function CautionCards({ analysis }: { analysis: PortfolioAnalysis }) {
  return (
    <section id="cautions" className="scroll-mt-4" aria-labelledby="cautions-title">
      <CardTitle id="cautions-title" className="text-xl">{t("Cautions to think through")}</CardTitle>
      <CardDescription>Worked out from your own figures. They explain the risks; the decisions stay yours.</CardDescription>
      <div className="-mx-4 mt-4 flex snap-x snap-mandatory scroll-px-4 gap-4 relative overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:items-start sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-2" tabIndex={0} role="region" aria-label={t("Cautions to think through")}>
        {ruleCards(analysis.flags, analysis.metrics).map((c) => <CautionCardView key={c.flagId} card={c} />)}
      </div>
    </section>
  );
}

function CautionCardView({ card }: { card: CautionCard }) {
  const s = SEVERITY[card.severity];
  return (
    <article className={`w-[86%] min-w-0 shrink-0 snap-start rounded-2xl border bg-card p-5 shadow-lift sm:w-auto sm:p-6 ${s.edge}`}>
      <Badge tone={s.tone}><s.Icon aria-hidden />{t(s.label)}</Badge>
      <h3 className="mt-2.5 text-lg font-semibold leading-snug">{card.title}</h3>
      <p className="mt-2"><Rich text={card.cautionExplanation} /></p>
      <h4 className="mt-4 text-sm font-semibold">{t("Tax and lock-in")}</h4>
      <p className="mt-0.5 text-sm"><Rich text={card.taxAndLiquidityNote} /></p>
      <h4 className="mt-4 text-sm font-semibold">{t("Questions to consider")}</h4>
      <ul className="mt-0.5 list-disc space-y-1 pl-5 text-sm marker:text-slate-400">
        {card.questionsToConsider.map((q) => <li key={q}>{q}</li>)}
      </ul>
    </article>
  );
}
