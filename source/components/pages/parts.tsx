"use client";
import { useState, type ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";

export const num = (s: string) => Number(s.replace(/[₹,\s%]/g, ""));

type Fields = Record<string, string>;
/** Boxes on the left, the answer on the right. */
export function useBoxes<T extends Fields>(initial: T, id: string) {
  const [v, setV] = useState(initial);
  const box = (k: keyof T & string, label: string, hint?: string) => <Field id={`${id}-${k}`} label={label} hint={hint}>{(a) => <Input {...a} inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>;
  const n = (k: keyof T & string) => (v[k].trim() === "" ? 0 : num(v[k]));
  return { v, many: (x: Partial<T>) => setV({ ...v, ...x }), set: (k: keyof T & string, x: string) => setV({ ...v, [k]: x }), box, n };
}
export const Split = ({ left, right }: { left: ReactNode; right: ReactNode }) => <div className="grid gap-6 lg:grid-cols-2"><div className="grid min-w-0 content-start gap-4 sm:grid-cols-2">{left}</div><div aria-live="polite" className="num min-w-0 rounded-xl bg-muted p-5">{right}</div></div>;
export const Row = ({ k, v, strong }: { k: ReactNode; v: ReactNode; strong?: boolean }) => <><dt>{k}</dt><dd className={strong ? "text-right font-semibold" : "text-right font-medium"}>{v}</dd></>;
export const Rows = ({ children }: { children: ReactNode }) => <dl className="mt-5 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">{children}</dl>;
export const Big = ({ label, children }: { label: string; children: ReactNode }) => <><p className="text-muted-foreground">{label}</p><p className="mt-1 text-4xl font-semibold leading-tight sm:text-5xl">{children}</p></>;
export const span = (m: number) => (m < 24 ? `${m} month${m === 1 ? "" : "s"}` : `${(m / 12).toFixed(1)} years`);
