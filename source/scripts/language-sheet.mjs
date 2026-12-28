// Writes one sheet a language for a native speaker to check. Run: node scripts/language-sheet.mjs
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

await build({ entryPoints: ["lib/i18n.ts"], bundle: true, platform: "node", format: "esm", outfile: ".build/i18n.mjs", alias: { "@": "." }, external: ["react"] });
const { KEYS, DICT } = await import(pathToFileURL(".build/i18n.mjs").href);
rmSync(".build", { recursive: true, force: true });
const cell = (s) => `"${s.replace(/"/g, '""')}"`;
mkdirSync("language-check", { recursive: true });
for (const [lang, name] of [["te", "telugu"], ["hi", "hindi"], ["kn", "kannada"], ["ta", "tamil"], ["ml", "malayalam"]]) {
  const rows = [["English", "Now on the site", "Correct? (yes or no)", "Better wording"], ...KEYS.map((k, i) => [k, DICT[lang][i], "", ""])];
  writeFileSync(`language-check/${name}.csv`, "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n");
}
