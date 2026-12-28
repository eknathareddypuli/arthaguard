// Builds the website into site/. index.html holds all code, styles and fonts and works alone;
// the few files beside it add installation and offline use.
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";

const read = (f) => readFileSync(f, "utf8");
const TITLE = "ArthaGuard: see the risks in your portfolio";
const DESCRIPTION = "Compare bank schemes, mutual funds and crypto after Indian tax and inflation. Educational analytics, no login.";
const URL_ = "https://arthaguard.eknathalabs.com/";

const shared = { bundle: true, minify: true, jsx: "automatic", alias: { "@": "." }, define: { "process.env.NODE_ENV": '"production"' }, legalComments: "none" };
const bundle = async (entry) => (await build({ ...shared, entryPoints: [entry], write: false, format: "iife", target: "es2022" })).outputFiles[0].text.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
const js = await bundle("scripts/entry.tsx");

// Latin with its width axis covers the text. The rupee sign sits in another file, so it is cut out into its own.
const face = (path, range) =>
  `@font-face{font-family:"Anek Latin Variable";font-style:normal;font-display:swap;font-weight:100 800;font-stretch:75% 125%;src:url(data:font/woff2;base64,${readFileSync(path).toString("base64")}) format("woff2");unicode-range:${range}}`;
const fonts =
  face("node_modules/@fontsource-variable/anek-latin/files/anek-latin-latin-standard-normal.woff2", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD") +
  face("scripts/anek-rupee.woff2", "U+20B9");
const css = (await postcss([tailwind({ optimize: { minify: true } })]).process(read("app/globals.css"), { from: "app/globals.css" })).css;
const icon = `data:image/svg+xml;base64,${Buffer.from(read("app/icon.svg")).toString("base64")}`;

const THEME = `<script>try{var t=JSON.parse(localStorage.getItem("arthaguard:prefs:v1")||"{}").theme;document.documentElement.dataset.theme=t==="dark"||t==="light"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}catch(e){}</script>`;
/** Search and share details. WhatsApp and others need a full image address. */
const about = (title, description, url, image) => `<title>${title}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="#0a1a3c">
<link rel="canonical" href="${url}">
<meta property="og:site_name" content="ArthaGuard">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="en_IN">
<meta property="og:image" content="${URL_}${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${title}">
<meta name="twitter:card" content="summary_large_image">`;

const html = `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${about(TITLE, DESCRIPTION, URL_, "share.jpg")}
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-192.png">
<link rel="icon" type="image/svg+xml" href="${icon}">
<!-- CONTACT: put an email address between the last two quotes to show it on the privacy page. -->
<meta name="arthaguard-contact" content="">
<!-- RATES: edit the numbers below on GitHub to update them. Keep the quotes, commas and dates in the same form. -->
<script type="application/json" id="arthaguard-rates">
${read("lib/rates.json").trim()}
</script>
<!-- BUDGET: after the Budget speech, put the date in writtenOn and add one entry a change. The README has an example. -->
<script type="application/json" id="arthaguard-budget">
${read("lib/budget.json").trim()}
</script>
${THEME}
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

// Pages of their own. Their text is written into the HTML here; the script then takes over.
rmSync(".build", { recursive: true, force: true });
await build({ ...shared, minify: false, entryPoints: ["scripts/page-html.tsx"], outfile: ".build/pages.mjs", platform: "node", format: "esm", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
const { pages } = await import(pathToFileURL(".build/pages.mjs").href);
rmSync(".build", { recursive: true, force: true });
const pageJs = await bundle("scripts/page-entry.tsx");
const written = pages.map((p) => {
  const out = `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${about(`${p.title} | ArthaGuard`, p.description, `${URL_}${p.slug}/`, `share-${p.slug}.jpg`)}
<link rel="apple-touch-icon" href="../icon-192.png">
<link rel="icon" type="image/svg+xml" href="${icon}">
${THEME}
<style>${fonts}${css}</style>
</head>
<body>
<div id="app" data-page="${p.slug}" class="screen flex min-h-dvh flex-col">${p.body}</div>
<script>${pageJs}</script>
</body>
</html>
`;
  mkdirSync(`site/${p.slug}`);
  writeFileSync(`site/${p.slug}/index.html`, out);
  return out;
});
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
writeFileSync("site/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["", ...pages.map((p) => `${p.slug}/`)].map((u) => `  <url><loc>${URL_}${u}</loc><lastmod>${day}</lastmod></url>`).join("\n")}\n</urlset>\n`);
writeFileSync("site/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${URL_}sitemap.xml\n`);
const version = createHash("sha256").update(html + written.join("")).digest("hex").slice(0, 12);
writeFileSync("site/sw.js", read("scripts/sw.js").replace("__VERSION__", version));
for (const f of ["manifest.webmanifest", "icon-192.png", "icon-512.png", "share.jpg", ...pages.map((p) => `share-${p.slug}.jpg`)]) copyFileSync(`scripts/${f}`, `site/${f}`);
// The PDF reader for fund statements. The page asks for it only when somebody opens one.
mkdirSync("site/pdf");
copyFileSync("node_modules/pdfjs-dist/legacy/build/pdf.min.mjs", "site/pdf/pdf.js");
copyFileSync("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", "site/pdf/pdf.worker.js");
copyFileSync("node_modules/pdfjs-dist/LICENSE", "site/pdf/LICENSE.txt");
mkdirSync("site/data");
copyFileSync("data/latest.json", "site/data/latest.json");
mkdirSync("site/.github/workflows", { recursive: true });
copyFileSync("scripts/daily-prices.yml", "site/.github/workflows/daily-prices.yml");
copyFileSync("scripts/daily-prices.yml", "site/daily-prices-copy.txt"); // easy to find when .github is hidden
writeFileSync("site/CNAME", "arthaguard.eknathalabs.com\n");
console.log(`site/index.html ready: ${Math.round(Buffer.byteLength(html) / 1024)} KB`);
