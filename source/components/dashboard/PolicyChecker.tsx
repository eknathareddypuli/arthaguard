"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { formatInr, formatPct } from "@/lib/format";
import { policyReturns, realReturnPct } from "@/lib/mathEngine";
import { RATES } from "@/lib/rates";
import type { BucketId, InsuranceHolding, Settings } from "@/lib/types";
import type { Prefill } from "./HoldingForm";
import { Return } from "./shared";

interface Props { settings: Settings; today: string; onAdd?: (bucket: BucketId, prefill: Prefill) => void }
/** Also a page of its own at /lic-policy-return/, where there is no portfolio to add to and no rates block to edit. */
export function PolicyChecker({ settings, today, onAdd }: Props) {
  const [v, setV] = useState({ policyType: "Traditional", annualPremium: "50000", premiumYears: "15", term: "20", maturityAmount: "1400000", sumAssured: "750000" });
  const n = (s: string) => Number(s.replace(/[₹,\s]/g, ""));
  const start = today;
  const maturity = `${Number(today.slice(0, 4)) + (n(v.term) || 0)}-${today.slice(5) === "02-29" ? "02-28" : today.slice(5)}`;
  const nums = [v.annualPremium, v.premiumYears, v.term, v.maturityAmount, v.sumAssured].map(n);
  const problem = nums.some((x) => !(x > 0)) ? "Fill in every box with an amount above 0."
    : nums[1] > 60 || nums[2] > 80 ? "Check the years: they are too long."
      : !Number.isInteger(nums[1]) || !Number.isInteger(nums[2]) ? "Use whole years."
        : nums[1] > nums[2] ? "Premiums cannot run longer than the policy." : null;
  const policy: InsuranceHolding = { id: "q", bucket: "insurance", policyName: "Quote", policyType: v.policyType as InsuranceHolding["policyType"], annualPremium: nums[0], premiumYears: nums[1], startDate: start, maturityDate: maturity, maturityAmount: nums[3], sumAssured: nums[4], surrenderValue: 0 };
  const r = problem ? null : policyReturns(policy, [policy], settings, today);
  const box = (key: keyof typeof v, label: string, hint?: string) => <Field id={`p-${key}`} label={label} hint={hint}>{(a) => <Input {...a} inputMode="decimal" value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} />}</Field>;
  const govt = RATES.smallSavings.rates;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <p className="mb-4 max-w-prose">Copy the figures from any LIC or private insurer quote. This works out the yearly return, which a quote may not show. The amounts below are only an example.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="p-type" label="Policy type">{(a) => <Select {...a} value={v.policyType} onChange={(e) => setV({ ...v, policyType: e.target.value })}><option value="Traditional">Endowment, money-back or whole life</option><option value="ULIP">ULIP</option></Select>}</Field>
          {box("annualPremium", "Premium a year (₹)")}
          {box("premiumYears", "Years you pay premium")}
          {box("term", "Years until maturity")}
          {box("maturityAmount", "Maturity amount quoted (₹)", "All payouts added up")}
          {box("sumAssured", "Sum assured (₹)")}
        </div>
      </div>
      <div aria-live="polite" className="rounded-lg bg-muted p-5">
        {r === null ? <p>{problem}</p> : (
          <>
            <p className="text-sm text-muted-foreground">Yearly return on premiums, after tax</p>
            <p className="num mt-1 text-4xl font-semibold leading-none">{formatPct(r.wholePostTaxPct)}</p>
            <dl className="num mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
              <dt>Total premiums</dt><dd className="text-right font-medium">{formatInr(nums[0] * nums[1])}</dd>
              <dt>After {formatPct(settings.inflationPct)} inflation, a year</dt><dd className="text-right font-medium"><Return pct={realReturnPct(r.wholePostTaxPct, settings.inflationPct)} /></dd>
              <dt>Tax on the payout</dt><dd className="text-right font-medium">{r.tax ? formatInr(r.tax) : "None"}</dd>
              {onAdd && <>
                <dt>For reference: PPF now, tax-free</dt><dd className="text-right font-medium">{formatPct(govt.ppf)}</dd>
                <dt>For reference: NSC now, before tax</dt><dd className="text-right font-medium">{formatPct(govt.nsc)}</dd>
              </>}
            </dl>
            <p className="mt-4 text-sm">{r.reason ? `The payout looks taxable, because ${r.reason}.` : "The payout looks tax-free under current rules."} Bonuses in a quote are usually not guaranteed. Part of the premium buys life cover, which a deposit does not give, so the two are not the same product.</p>
            {onAdd && <Button variant="outline" size="sm" className="mt-4" onClick={() => onAdd("insurance", { policyType: v.policyType, annualPremium: v.annualPremium, premiumYears: v.premiumYears, maturityAmount: v.maturityAmount, sumAssured: v.sumAssured })}><Plus />I own this policy</Button>}
          </>
        )}
      </div>
    </div>
  );
}
