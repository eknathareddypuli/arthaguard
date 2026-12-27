"use client";
import { useEffect } from "react";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { initPrefs, setPrefs } from "@/lib/prefs";

/** Used by `npm run dev`. The published page starts from scripts/entry.tsx. */
export default function Page() {
  useEffect(() => { initPrefs(); setPrefs({}); }, []);
  return <Dashboard />;
}
