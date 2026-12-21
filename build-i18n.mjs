// Generates tr/index.html and de/index.html from index.html + i18n.js, plus sitemap.xml.
// Run after editing index.html or i18n.js:  node build-i18n.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import vm from "node:vm";

const SITE = "https://snahmd.com";
const LANGS = ["en", "tr", "de"];
const ctx = {};
vm.runInNewContext(readFileSync("i18n.js", "utf8"), ctx);
const I18N = ctx.I18N;
const src = readFileSync("index.html", "utf8");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const must = (html, re, repl) => {
  if (!re.test(html)) throw new Error("pattern not found: " + re);
  return html.replace(re, repl);
};

for (const lang of LANGS.filter((l) => l !== "en")) {
  const d = I18N[lang];
  const url = `${SITE}/${lang}/`;
  let html = src;
  html = must(html, /<html lang="en">/, `<html lang="${lang}">`);
  html = must(html, /<title>[^<]*<\/title>/, `<title>${esc(d._title)}</title>`);
  html = must(html, /(<meta name="description" content=")[^"]*(")/, `$1${esc(d._description)}$2`);
  html = must(html, /(<meta property="og:title" content=")[^"]*(")/, `$1${esc(d._title)}$2`);
  html = must(html, /(<meta property="og:description" content=")[^"]*(")/, `$1${esc(d._description)}$2`);
  html = must(html, /(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`);
  html = must(html, /(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`);
  const LOC = { en: "en_US", tr: "tr_TR", de: "de_DE" };
  html = html.replace(/  <meta property="og:locale(?::alternate)?" content="[^"]*">\n/g, "");
  html = must(html, /(  <meta property="og:url")/, `  <meta property="og:locale" content="${LOC[lang]}">\n` + LANGS.filter((l) => l !== lang).map((l) => `  <meta property="og:locale:alternate" content="${LOC[l]}">\n`).join("") + "$1");
  html = must(html, /(<meta property="og:image" content=")[^"]*(")/, `$1${SITE}/assets/og-${lang}.jpg$2`);
  html = must(html, /"jobTitle": "[^"]*"/, `"jobTitle": "${esc(d["hero.eyebrow"])}"`);
  html = must(html, /"description": "Designs, builds and runs web apps, mobile apps and online games\."/, `"description": "${esc(d["hero.title.full"])}"`);
  // language links: mark this page
  html = must(html, / aria-current="page"/, "");
  html = must(html, new RegExp(`(<a href="/${lang}/" data-lang="${lang}"[^>]*)>`), `$1 aria-current="page">`);
  // translated texts (every data-i18n element holds plain text only)
  html = html.replace(/<(\w+)([^>]*\bdata-i18n="([^"]+)"[^>]*)>([^<]*)<\/\1>/g, (m, tag, attrs, key, text) =>
    d[key] != null ? `<${tag}${attrs}>${esc(d[key])}</${tag}>` : m);
  // relative paths now live one folder deeper
  html = html.replace(/(href|src)="(?!https?:|\/|#|mailto:|data:)/g, '$1="../');
  html = html.replace(/srcset="([^"]*)"/g, (m, v) => `srcset="${v.replace(/(^|,\s*)(?!https?:|\/)/g, "$1../")}"`);
  mkdirSync(lang, { recursive: true });
  writeFileSync(`${lang}/index.html`, html);
  console.log(`wrote ${lang}/index.html (${html.length} bytes)`);
}

const alt = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE}/${l === "en" ? "" : l + "/"}"/>`).join("\n") +
  `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/"/>`;
const urls = LANGS.map((l) => `  <url>\n    <loc>${SITE}/${l === "en" ? "" : l + "/"}</loc>\n${alt}\n  </url>`).join("\n");
writeFileSync("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`);
console.log("wrote sitemap.xml");
