import type { Portfolio } from "./types";
import { portfolioSchema } from "./validation";

const MARK = "arthaguard-backup";
export const toBackup = (p: Portfolio) => JSON.stringify({ file: MARK, ...p }, null, 1);
/** The whole portfolio, or null if this is not a backup or was damaged. */
export function fromBackup(text: string): Portfolio | null {
  try {
    const raw = JSON.parse(text) as { file?: string };
    if (raw?.file !== MARK) return null;
    const p = portfolioSchema.safeParse(raw);
    return p.success ? p.data : null;
  } catch { return null; }
}
export function download(name: string, parts: BlobPart[], type: string) {
  const url = URL.createObjectURL(new Blob(parts, { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
