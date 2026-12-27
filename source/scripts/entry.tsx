import { createRoot } from "react-dom/client";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { initPrefs } from "@/lib/prefs";

initPrefs();
createRoot(document.getElementById("app")!).render(<Dashboard />);

// Offline copy. Needs sw.js beside index.html; without it the site simply works online.
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
}
