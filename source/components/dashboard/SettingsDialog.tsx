"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { formatDate } from "@/lib/format";
import { TAX_RULES } from "@/lib/taxRules";
import { TAX_SLABS, type Owner, type Settings } from "@/lib/types";
import { settingsSchema } from "@/lib/validation";

export function SettingsDialog({ settings, family, onSave, onClose }: { settings: Settings; family: readonly Owner[]; onSave(s: Settings): void; onClose(): void }) {
  const [slab, setSlab] = useState(String(settings.taxSlabPct));
  const [inflation, setInflation] = useState(String(settings.inflationPct));
  const [cess, setCess] = useState(settings.includeCess);
  const [slabs, setSlabs] = useState(settings.slabs ?? {});
  const [error, setError] = useState<string>();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Assumptions" description="Every figure on the page uses these.">
      <form className="space-y-4" noValidate onSubmit={(e) => {
        e.preventDefault();
        const parsed = settingsSchema.safeParse({ taxSlabPct: Number(slab), inflationPct: inflation.trim() === "" ? NaN : Number(inflation), includeCess: cess, ...(Object.keys(slabs).length ? { slabs } : {}) });
        if (!parsed.success) return setError("Enter a rate between 0 and 25");
        onSave(parsed.data);
      }}>
        <Field id="s-slab" label="Income tax slab" hint="Used for deposits and debt funds">
          {(a) => <Select {...a} value={slab} onChange={(e) => setSlab(e.target.value)}>{TAX_SLABS.map((s) => <option key={s} value={s}>{s}%</option>)}</Select>}
        </Field>
        {family.map((o) => (
          <Field key={o} id={`s-${o}`} label={`${o}'s tax slab`}>
            {(a) => <Select {...a} value={String(slabs[o] ?? "")} onChange={(e) => { const next = { ...slabs }; if (e.target.value === "") delete next[o]; else next[o] = Number(e.target.value); setSlabs(next); }}><option value="">Same as mine</option>{TAX_SLABS.map((s) => <option key={s} value={s}>{s}%</option>)}</Select>}
          </Field>
        ))}
        <Field id="s-inflation" label="Inflation (% a year)" hint="6% is an assumption, close to recent CPI. Change it to test other cases" error={error}>
          {(a) => <Input {...a} inputMode="decimal" value={inflation} onChange={(e) => setInflation(e.target.value)} />}
        </Field>
        <Checkbox label="Include the 4% health and education cess, so a 30% rate becomes 31.2%" checked={cess} onChange={(e) => setCess(e.target.checked)} />
        <p className="text-sm text-muted-foreground">Tax rules are for {TAX_RULES.taxYear}, reviewed on {formatDate(TAX_RULES.reviewedOn)}. Surcharge and set-off of capital losses are not modelled.</p>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Save</Button></div>
      </form>
    </Dialog>
  );
}
