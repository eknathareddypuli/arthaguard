"use client";
/**
 * Motion rules for the whole site: movements last under half a second, play once,
 * and are skipped entirely when the device asks for reduced motion.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export const MOTION_MS = 420;
const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";
export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** True from the first time the element is on screen. */
export function useSeen<T extends Element>(): [(node: T | null) => void, boolean] {
  const [seen, setSeen] = useState(false);
  const observer = useRef<IntersectionObserver | null>(null);
  const ref = useCallback((node: T | null) => {
    observer.current?.disconnect();
    if (!node) return;
    if (typeof IntersectionObserver === "undefined" || reducedMotion()) return setSeen(true);
    observer.current = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setSeen(true); observer.current?.disconnect(); }
    }, { threshold: 0.2 });
    observer.current.observe(node);
  }, []);
  return [ref, seen];
}

/** Moves a displayed number to its new value. */
export function useRolling(value: number): number {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  const current = useRef(shown);
  useEffect(() => {
    const from = current.current;
    const show = (n: number) => { current.current = n; setShown(n); };
    if (from === value) return;
    if (reducedMotion() || document.hidden) return show(value);
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / MOTION_MS);
      show(p === 1 ? value : from + (value - from) * (1 - (1 - p) ** 3));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // Frames stop in a background tab, so the final value never depends on them.
    const done = setTimeout(() => { cancelAnimationFrame(frame); show(value); }, MOTION_MS + 150);
    return () => { cancelAnimationFrame(frame); clearTimeout(done); };
  }, [value]);
  return shown;
}

/** Slides every [data-flip] element from where it was to where it is now, even across lists. */
export function useFlip<T extends HTMLElement>(signature: string) {
  const root = useRef<T>(null);
  const before = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const base = el.getBoundingClientRect();
    const first = before.current.size === 0;
    const next = new Map<string, { x: number; y: number }>();
    for (const node of el.querySelectorAll<HTMLElement>("[data-flip]")) {
      const r = node.getBoundingClientRect();
      const at = { x: r.left - base.left, y: r.top - base.top };
      next.set(node.dataset.flip!, at);
      const old = before.current.get(node.dataset.flip!);
      if (first || reducedMotion()) continue;
      if (old && (Math.abs(old.x - at.x) > 1 || Math.abs(old.y - at.y) > 1)) {
        node.animate([{ transform: `translate(${old.x - at.x}px, ${old.y - at.y}px)`, opacity: 0.6 }, { transform: "none", opacity: 1 }], { duration: MOTION_MS, easing: EASE });
      } else if (!old) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
    }
    before.current = next;
  }, [signature]);
  return root;
}
