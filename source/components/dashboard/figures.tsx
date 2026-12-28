"use client";
import { useState } from "react";
import { Field, Input } from "@/components/ui/field";

export const num = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(/[₹,\s%]/g, "")));
export const amount = (s: string) => (s.trim() === "" ? 0 : num(s));
/** A box of figures that saves when the visitor leaves a field, once every figure makes sense. */
export function useFigures<K extends string>(initial: Record<K, string>, rules: Partial<Record<K, readonly [number, number]>>, save: (v: Record<K, number>) => void) {
  const [v, setV] = useState(initial);
  const bad = (k: K) => { const [lo, hi] = rules[k] ?? [0, 1e12]; const n = amount(v[k]); return !(n >= lo && n <= hi); };
  const keys = Object.keys(initial) as K[];
  const nums = Object.fromEntries(keys.map((k) => [k, amount(v[k])])) as Record<K, number>;
  const ok = keys.every((k) => !bad(k));
  const box = (k: K, label: string, hint?: string) => (
    <Field id={`g-${k}`} label={label} hint={hint} error={bad(k) ? `Enter a number from ${(rules[k] ?? [0])[0]} to ${((rules[k] ?? [0, 1e12])[1] as number).toLocaleString("en-IN")}` : undefined}>
      {(a) => <Input {...a} inputMode="decimal" autoComplete="off" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} onBlur={() => { if (ok) save(nums); }} />}
    </Field>
  );
  return { v, nums, ok, box, set: (k: K, value: string) => setV({ ...v, [k]: value }) };
}
export const show = (n: number | undefined) => (n === undefined || n === 0 ? "" : String(n));
