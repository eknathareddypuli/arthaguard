import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const control = "h-10 w-full rounded-md border border-input bg-card px-3 text-base aria-invalid:border-rose-600";

export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cn(control, className)} {...p} />;
export const Select = ({ className, ...p }: ComponentProps<"select">) => <select className={cn(control, className)} {...p} />;

interface FieldProps { id: string; label: string; hint?: string; error?: string; className?: string; children: (a11y: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode }

export function Field({ id, label, hint, error, className, children }: FieldProps) {
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={cn("mt-1 text-xs", error ? "text-rose-700" : "text-muted-foreground")}>{note}</p>}
    </div>
  );
}

export const Checkbox = ({ label, className, ...p }: ComponentProps<"input"> & { label: string }) => (
  <label className={cn("flex items-start gap-2 text-sm", className)}>
    <input type="checkbox" className="mt-0.5 size-4 accent-primary" {...p} />
    <span>{label}</span>
  </label>
);
