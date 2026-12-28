"use client";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { ruleCards } from "@/lib/cautionRules";
import { formatDate, formatInr, formatPct } from "@/lib/format";
import { DISCLAIMER, TAX_RULES } from "@/lib/taxRules";
import type { PortfolioAnalysis, Settings } from "@/lib/types";
import { BUCKETS } from "./shared";

interface Props { analysis: PortfolioAnalysis; settings: Settings; today: string; sample: boolean; owed: number; onDone(): void }

/** Draws a print-only page and opens the browser's print window, where "Save as PDF" is a choice. */
export function Report({ analysis, settings, today, sample, owed, onDone }: Props) {
  useEffect(() => {
    const title = document.title;
    document.title = `ArthaGuard report ${today}`;
    const finish = () => { document.title = title; onDone(); };
    window.addEventListener("afterprint", finish, { once: true });
    const open = setTimeout(() => window.print(), 60);
    return () => { clearTimeout(open); window.removeEventListener("afterprint", finish); document.title = title; };
    // Opens once, for the moment the button was pressed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const m = analysis.metrics;
  const cell = { padding: "5px 8px", borderBottom: "1px solid #dde3eb", verticalAlign: "top" as const };
  const right = { ...cell, textAlign: "right" as const, whiteSpace: "nowrap" as const };
  const h2 = { fontSize: 15, fontWeight: 700, margin: "20px 0 6px", breakAfter: "avoid" as const };
  return createPortal(
    <article className="report num" style={{ color: "#0f172a", fontSize: 11.5, lineHeight: 1.45 }}>
      <div aria-hidden style={{ position: "fixed", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none" }}>
        <span style={{ fontSize: 110, fontWeight: 800, color: "#0f172a", opacity: 0.045, transform: "rotate(-32deg)" }}>ArthaGuard</span>
      </div>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "end", borderBottom: "2px dashed #e08a00", paddingBottom: 10 }}>
        <div><h1 style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>ArthaGuard</h1><p style={{ marginTop: 4 }}>Portfolio risk report{sample ? " (sample data)" : ""}</p></div>
        <p>{formatDate(today)}</p>
      </header>
      <dl style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginTop: 14 }}>
        {[["Total net worth", formatInr(m.totalValueInr - owed)], ["Post-tax yield", formatPct(m.postTaxYieldPct)], ["After inflation", formatPct(m.realReturnPct, 1, true)], ["Risk score", `${m.riskScore} (${analysis.riskRating})`]].map(([l, v]) => <div key={l}><dt style={{ color: "#526079" }}>{l}</dt><dd style={{ fontSize: 18, fontWeight: 700 }}>{v}</dd></div>)}
      </dl>
      {owed > 0 && <p style={{ marginTop: 8, color: "#526079" }}>{formatInr(m.totalValueInr)} owned, less {formatInr(owed)} in loans.</p>}
      <h2 style={h2}>Holdings</h2>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr style={{ textAlign: "left" }}>{["Holding", "Value", "Share", "Before tax", "After tax", "After inflation", "Risk"].map((h, i) => <th key={h} style={i > 0 && i < 6 ? right : cell}>{h}</th>)}</tr></thead>
        <tbody>
          {analysis.holdings.map((h) => (
            <tr key={h.id} style={{ breakInside: "avoid" }}>
              <td style={cell}>{h.label}<br /><span style={{ color: "#526079" }}>{BUCKETS[h.bucket].short}, {h.subType}</span></td>
              <td style={right}>{formatInr(h.value)}</td><td style={right}>{formatPct(h.weightPct)}</td><td style={right}>{formatPct(h.preTaxPct)}</td><td style={right}>{formatPct(h.postTaxPct)}</td><td style={right}>{formatPct(h.realPct)}</td><td style={cell}>{h.risk}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 style={h2}>Cautions</h2>
      {ruleCards(analysis.flags, m).map((c) => (
        <section key={c.flagId} style={{ breakInside: "avoid", borderLeft: `3px solid ${c.severity === "high" ? "#be123c" : c.severity === "medium" ? "#e08a00" : "#8290a6"}`, padding: "2px 0 2px 10px", marginBottom: 10 }}>
          <h3 style={{ fontWeight: 700, fontSize: 12.5 }}>{c.title}</h3><p>{c.cautionExplanation}</p><p style={{ color: "#526079" }}>{c.taxAndLiquidityNote}</p>
        </section>
      ))}
      <h2 style={h2}>Assumptions</h2>
      <p>{settings.taxSlabPct}% tax slab{settings.includeCess ? " plus 4% cess" : ", without cess"}, {formatPct(settings.inflationPct)} inflation, tax rules for {TAX_RULES.taxYear}. Yields look back and are not forecasts.</p>
      <p style={{ marginTop: 14, borderTop: "1px solid #dde3eb", paddingTop: 8, color: "#526079" }}>{DISCLAIMER}</p>
    </article>,
    document.body,
  );
}
