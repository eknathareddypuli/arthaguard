/** What the privacy page says and does. Change UPDATED_ON whenever its meaning changes. */
export const PRIVACY_UPDATED_ON = "2026-12-28";
const PREFIX = "arthaguard";

/** Set on GitHub in the CONTACT line of index.html. Nothing is shown while it is empty. */
export function contactEmail(): string | null {
  const v = document.querySelector<HTMLMetaElement>('meta[name="arthaguard-contact"]')?.content.trim() ?? "";
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v) ? v : null;
}

/** Removes everything ArthaGuard saved here and nothing that another site saved. Throws if the browser refuses. */
export async function deleteMyData(): Promise<void> {
  for (const k of Object.keys(window.localStorage)) if (k.startsWith(`${PREFIX}:`)) window.localStorage.removeItem(k);
  if (Object.keys(window.localStorage).some((k) => k.startsWith(`${PREFIX}:`))) throw new Error("storage was not cleared");
  if ("caches" in window) for (const k of await caches.keys()) if (k.startsWith(`${PREFIX}-`)) await caches.delete(k);
}
