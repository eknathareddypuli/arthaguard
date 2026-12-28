// Builds the website into site/. index.html holds all code, styles and fonts and works alone;
// the few files beside it add installation and offline use.
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";

const read = (f) => readFileSync(f, "utf8");
const TITLE = "ArthaGuard: see the risks in your portfolio";
const DESCRIPTION = "Compare bank schemes, mutual funds and crypto after Indian tax and inflation. Educational analytics, no login.";
const URL_ = "https://arthaguard.eknathalabs.com/";

const js = (await build({
  entryPoints: ["scripts/entry.tsx"], bundle: true, minify: true, write: false, format: "iife", target: "es2022",
  jsx: "automatic", alias: { "@": "." }, define: { "process.env.NODE_ENV": '"production"' }, legalComments: "none",
})).outputFiles[0].text.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");

// Latin with its width axis covers the text. The rupee sign sits in another file, so it is cut out into its own.
const face = (path, range) =>
  `@font-face{font-family:"Anek Latin Variable";font-style:normal;font-display:swap;font-weight:100 800;font-stretch:75% 125%;src:url(data:font/woff2;base64,${readFileSync(path).toString("base64")}) format("woff2");unicode-range:${range}}`;
const fonts =
  face("node_modules/@fontsource-variable/anek-latin/files/anek-latin-latin-standard-normal.woff2", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD") +
  face("scripts/anek-rupee.woff2", "U+20B9");
const css = (await postcss([tailwind({ optimize: { minify: true } })]).process(read("app/globals.css"), { from: "app/globals.css" })).css;
const icon = `data:image/svg+xml;base64,${Buffer.from(read("app/icon.svg")).toString("base64")}`;

const html = `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${TITLE}</title>
<meta name="description" content="${DESCRIPTION}">
<meta name="theme-color" content="#0f172a">
<link rel="canonical" href="${URL_}">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${DESCRIPTION}">
<meta property="og:url" content="${URL_}">
<meta property="og:type" content="website">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-192.png">
<link rel="icon" type="image/svg+xml" href="${icon}">
<!-- CONTACT: put an email address between the last two quotes to show it on the privacy page. -->
<meta name="arthaguard-contact" content="">
<!-- RATES: edit the numbers below on GitHub to update them. Keep the quotes, commas and dates in the same form. -->
<script type="application/json" id="arthaguard-rates">
${read("lib/rates.json").trim()}
</script>
<script>try{var t=JSON.parse(localStorage.getItem("arthaguard:prefs:v1")||"{}").theme;document.documentElement.dataset.theme=t==="dark"||t==="light"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}catch(e){}</script>
<style>${fonts}${css}</style>
</head>
<body>
<div id="app" class="screen flex min-h-dvh flex-col"><noscript><p style="padding:2rem">ArthaGuard needs JavaScript, because every calculation runs in your browser.</p></noscript></div>
<script>${js}</script>
</body>
</html>
`;
rmSync("site", { recursive: true, force: true });
mkdirSync("site");
writeFileSync("site/index.html", html);
const version = createHash("sha256").update(html).digest("hex").slice(0, 12);
writeFileSync("site/sw.js", read("scripts/sw.js").replace("__VERSION__", version));
for (const f of ["manifest.webmanifest", "icon-192.png", "icon-512.png"]) copyFileSync(`scripts/${f}`, `site/${f}`);
mkdirSync("site/data");
copyFileSync("data/latest.json", "site/data/latest.json");
mkdirSync("site/.github/workflows", { recursive: true });
copyFileSync("scripts/daily-prices.yml", "site/.github/workflows/daily-prices.yml");
copyFileSync("scripts/daily-prices.yml", "site/daily-prices-copy.txt"); // easy to find when .github is hidden
writeFileSync("site/CNAME", "arthaguard.eknathalabs.com\n");
console.log(`site/index.html ready: ${Math.round(Buffer.byteLength(html) / 1024)} KB`);
