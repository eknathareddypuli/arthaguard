"use client";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface Column<T> { label: string; right?: boolean; cell(row: T): ReactNode; sort?(row: T): number | string | null; ascFirst?: boolean }

/** Sortable table. Rows without a value always sort last. The first column stays visible while scrolling. */
export function DataTable<T>({ rows, columns, rowKey, label, initial, limit, minWidth = "48rem" }: { rows: readonly T[]; columns: Column<T>[]; rowKey(r: T): string; label: string; initial?: { col: number; desc: boolean }; limit?: number; minWidth?: string }) {
  const [sort, setSort] = useState(initial ?? null);
  const by = sort ? columns[sort.col].sort : undefined;
  const sorted = by && sort ? [...rows].sort((a, b) => {
    const x = by(a);
    const y = by(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y)) * (sort.desc ? -1 : 1);
  }) : rows;
  return (
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full border-collapse text-sm" style={{ minWidth }}>
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            {columns.map((c, i) => {
              const active = sort?.col === i;
              const Arrow = active && !sort.desc ? ArrowUp : ArrowDown;
              return (
                <th key={c.label} scope="col" aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined} className={cn("px-3 py-2 align-bottom font-medium first:sticky first:left-0 first:bg-card first:pl-0", c.right && "text-right")}>
                  {c.sort ? (
                    <button type="button" className={cn("inline-flex min-h-6 items-center gap-1 text-left hover:text-foreground", active && "text-foreground")} onClick={() => setSort({ col: i, desc: active ? !sort.desc : !c.ascFirst })}>
                      {c.label}<Arrow aria-hidden className={cn("size-3.5 shrink-0", !active && "invisible")} />
                    </button>
                  ) : c.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, limit).map((r) => (
            <tr key={rowKey(r)} className="border-b align-top last:border-0">
              {columns.map((c, i) => i === 0
                ? <th key={c.label} scope="row" className="sticky left-0 min-w-36 max-w-64 bg-card py-2.5 pr-3 text-left font-medium">{c.cell(r)}</th>
                : <td key={c.label} className={cn("px-3 py-2.5", c.right && "num text-right")}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
