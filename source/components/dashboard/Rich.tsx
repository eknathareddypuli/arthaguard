"use client";
import { Popover } from "radix-ui";
import { Fragment } from "react";
import { GLOSSARY, splitTerms } from "@/lib/glossary";

/** A dotted word that opens a one-line meaning. */
export const Term = ({ children }: { children: string }) => (
  <Popover.Root>
    <Popover.Trigger className="cursor-help rounded-sm underline decoration-dotted decoration-from-font underline-offset-4">{children}</Popover.Trigger>
    <Popover.Portal>
      <Popover.Content sideOffset={6} collisionPadding={12} className="settle z-50 max-w-64 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground shadow-lift">
        <strong className="font-semibold">{children}</strong>: {GLOSSARY[children]}
        <Popover.Arrow className="fill-primary" />
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
);

/** Plain text with its known finance words made tappable. */
export const Rich = ({ text }: { text: string }) => splitTerms(text).map((p, i) => (p.term ? <Term key={i}>{p.text}</Term> : <Fragment key={i}>{p.text}</Fragment>));
