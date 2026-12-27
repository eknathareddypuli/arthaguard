import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium [&_svg]:size-3.5", {
  variants: {
    tone: {
      neutral: "bg-slate-100 text-slate-700",
      good: "bg-emerald-50 text-emerald-800",
      warn: "bg-amber-100 text-amber-900",
      bad: "bg-rose-100 text-rose-900",
    },
  },
  defaultVariants: { tone: "neutral" },
});
export type Tone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export const Badge = ({ className, tone, ...p }: ComponentProps<"span"> & { tone?: Tone }) => (
  <span className={cn(badgeVariants({ tone }), className)} {...p} />
);
