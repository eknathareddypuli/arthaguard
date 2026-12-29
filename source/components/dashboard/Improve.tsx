"use client";
import { ArrowRight } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";
import { AREA_CALC, AREA_NAMES, type Area, type Tip } from "@/lib/improve";

/** What a step would do, for one or two areas. Quiet when there is nothing to point out. */
export function Ways({ tips, areas, plain }: { tips: Record<Area, Tip[]>; areas: readonly Area[]; plain?: boolean }) {
  const list = areas.flatMap((a) => tips[a]);
  const calcs = areas.filter((a) => !tips[a].some((x) => x.href === AREA_CALC[a][0]));
  const more = calcs.length > 0 && <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1">{calcs.map((a) => <a key={a} href={AREA_CALC[a][0]} className="inline-flex min-h-8 items-center gap-1.5 font-medium underline decoration-slate-400 underline-offset-4">{AREA_CALC[a][1]}</a>)}</p>;
  const body = list.length === 0 ? <p className="mt-1 text-muted-foreground">Nothing to point out in {areas.map((a) => AREA_NAMES[a].toLowerCase()).join(" or ")} today.</p> : (
    <ul className="mt-2 divide-y">{list.map((x) => <li key={x.id} className="num py-3"><p className="break-words font-semibold">{x.title}</p><p className="max-w-prose break-words text-muted-foreground">{x.detail}</p>{x.href && <a href={x.href} className="mt-0.5 inline-flex min-h-8 items-center gap-1.5 font-medium underline decoration-slate-400 underline-offset-4">{x.link}<ArrowRight aria-hidden className="size-4" /></a>}</li>)}</ul>
  );
  return plain
    ? <section aria-label="Ways to Improve" className="mt-4 rounded-xl bg-muted px-5 py-4"><h3 className="font-semibold">Ways to Improve</h3>{body}{more}</section>
    : <Card><CardTitle>Ways to Improve</CardTitle>{body}{more}</Card>;
}
