"use client";
import { Clock } from "lucide-react";
import { formatPrice } from "@/lib/format";
import { quoteTag, type PriceKind } from "@/lib/freshness";
import type { PriceBook, PriceQuote } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Return } from "./shared";

/** Public prices, each with its own time. Values change in place, without flashing. */
export function MarketStrip({ prices, className }: { prices: PriceBook; className?: string }) {
  const items: { name: string; q: PriceQuote | undefined; kind: PriceKind; show(n: number): string }[] = [
    { name: "Bitcoin", q: prices.crypto.BTC, kind: "crypto", show: formatPrice },
    { name: "Ethereum", q: prices.crypto.ETH, kind: "crypto", show: formatPrice },
    { name: "Gold 24K, 1 gram", q: prices.gold, kind: "gold", show: formatPrice },
    { name: "US dollar", q: prices.usdInr, kind: "fx", show: (n) => `₹${n.toFixed(2)}` },
  ];
  return (
    <section aria-label="Market prices" className={cn("border-b", className)}>
      <dl tabIndex={0} className="mx-auto flex max-w-7xl gap-x-8 relative overflow-x-auto px-4 py-2.5 sm:px-6 lg:justify-between">
        {items.map(({ name, q, kind, show }) => {
          if (!q?.price) return null;
          const tag = quoteTag(q, kind);
          return (
            <div key={name} className="num shrink-0 whitespace-nowrap text-sm">
              <dt className="inline text-muted-foreground">{name} </dt>
              <dd className="inline"><strong className="font-semibold">{show(q.price)}</strong>{typeof q.changePct === "number" && <> <Return pct={q.changePct} digits={2} /></>}
                <span className={cn("block text-xs", tag.old ? "text-amber-800" : "text-muted-foreground")}>{tag.old && <Clock aria-hidden className="mr-1 inline size-3 -translate-y-px" />}{tag.text}{kind === "gold" && ", before duty and GST"}</span>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
