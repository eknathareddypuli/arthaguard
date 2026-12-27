import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Card = ({ className, ...p }: ComponentProps<"section">) => (
  <section className={cn("min-w-0 rounded-2xl border bg-card p-5 shadow-lift sm:p-6", className)} {...p} />
);
export const CardTitle = ({ className, ...p }: ComponentProps<"h2">) => (
  <h2 className={cn("text-xl font-semibold leading-tight", className)} {...p} />
);
export const CardDescription = ({ className, ...p }: ComponentProps<"p">) => (
  <p className={cn("mt-1 max-w-prose text-sm text-muted-foreground", className)} {...p} />
);
