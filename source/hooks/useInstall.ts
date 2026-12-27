"use client";
import { useEffect, useState } from "react";

interface InstallEvent extends Event { prompt(): Promise<unknown> }

/** Offers installation only when the browser says it is possible. */
export function useInstall(): (() => void) | null {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const ready = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    const done = () => setEvent(null);
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", ready); window.removeEventListener("appinstalled", done); };
  }, []);
  return event && (() => { void event.prompt(); setEvent(null); });
}
