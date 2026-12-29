"use strict";
// Post-build checks on the generated _site directory.
const fs = require("node:fs");
const path = require("node:path");

const dir = path.resolve(process.argv[2] || "_site");
const errors = [];
const exists = (f) => fs.existsSync(path.join(dir, f));
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const fail = (m) => errors.push(m);
const NOINDEX = '<meta name="robots" content="noindex, nofollow">';
const INDEX = '<meta name="robots" content="index, follow">';
const ASSET_VERSION = /\?v=\d+/;
const LEGAL = ["privacy-policy", "terms-and-conditions", "disclaimer", "acceptable-use-policy", "copyright-policy", "contact"].map((n) => n + ".html");
const APP = ["index.html", "tool.html", "404.html"];

for (const f of ["index.html", "tool.html", "404.html", "styles.css", "lib.js", "ui.js", "script.js", "tool.js",
  "icons.svg", "_headers", ...LEGAL, "sitemap.xml", "map-1.json", "map-2.json", "robots.txt", "favicon.svg", "favicon.ico",
  "apple-touch-icon.png", "social-preview.png"]) {
  if (!exists(f)) fail(`missing ${f}`);
}
for (const f of ["tests", "package.json", "Gemfile", "README.md"]) {
  if (exists(f)) fail(`${f} must not be published`);
}

for (const f of ["comments.js", "comments.html"]) if (exists(f)) fail(`${f} must not exist`);
const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2190}-\u{21FF}]/u;
for (const f of [...APP, ...LEGAL, "script.js", "tool.js", "ui.js"]) {
  if (exists(f) && emoji.test(read(f))) fail(`${f}: contains an emoji or symbol character`);
}

const descriptions = new Set();
const titles = new Set();
for (const page of [...APP, ...LEGAL]) {
  if (!exists(page)) continue;
  const html = read(page);
  const legal = LEGAL.includes(page);
  if (/\{\{|\{%/.test(html)) fail(`${page}: unrendered Liquid`);
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail(`${page}: expected exactly one h1`);
  if ((html.match(/<title>/g) || []).length !== 1) fail(`${page}: expected one title`);
  if ((html.match(/name="description"/g) || []).length !== 1) fail(`${page}: expected one description`);
  if ((html.match(/name="robots"/g) || []).length !== 1) fail(`${page}: expected one robots meta`);
  if (!html.includes(legal ? INDEX : NOINDEX)) fail(`${page}: robots meta must be ${legal ? "index, follow" : "noindex, nofollow"}`);
  const canon = (html.match(/rel="canonical"/g) || []).length;
  if (legal && canon !== 1) fail(`${page}: legal pages need one canonical`);
  if (!legal && (canon || /og:url/.test(html))) fail(`${page}: noindex pages must not declare canonical/og:url`);
  if (/application\/ld\+json/.test(html)) fail(`${page}: unexpected structured data`);
  const d = html.match(/name="description" content="([^"]+)"/);
  const t = html.match(/<title>([^<]+)<\/title>/);
  if (d && descriptions.has(d[1])) fail(`${page}: duplicate description`);
  if (t && titles.has(t[1])) fail(`${page}: duplicate title`);
  if (d) descriptions.add(d[1]);
  if (t) titles.add(t[1]);
  for (const m of html.matchAll(/(?:<script[^>]+src|<link[^>]+rel="stylesheet"[^>]+href)="(\/[^"]+)"/g)) {
    if (!ASSET_VERSION.test(m[1])) fail(`${page}: asset ${m[1]} is not versioned (needed for immutable caching)`);
  }
  if (/cdnjs|fontawesome\.com\/releases/.test(html)) fail(`${page}: external Font Awesome`);
  if (/\sstyle="/.test(html)) fail(`${page}: inline style attribute`);
  if (legal) {
    if (/googletagmanager|gtag/.test(html)) fail(`${page}: legal pages must not load analytics`);
    if (!/Last updated: <time datetime="\d{4}-\d{2}-\d{2}">/.test(html)) fail(`${page}: missing last-updated date`);
    if (/lorem ipsum|todo|placeholder|\[your |example@|tbd/i.test(html)) fail(`${page}: placeholder text`);
    if (html.replace(/<[^>]+>/g, " ").split(/\s+/).length < 250) fail(`${page}: content too short`);
  }
  if (!/class="site-footer"/.test(html)) fail(`${page}: missing shared footer`);
  for (const l of LEGAL) if (!html.includes(`href="/${l.replace(".html", "")}"`)) fail(`${page}: footer is missing a link to ${l}`);
  for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)"/g)) {
    // Cloudflare Pages serves /name.html at /name, so extensionless links map to name.html
    const target = m[1] === "/" ? "index.html" : m[1].slice(1);
    if (/\.html$/.test(m[1])) fail(`${page}: link ${m[1]} would redirect; use the extensionless address`);
    if (!exists(target) && !exists(target + ".html")) fail(`${page}: broken local reference ${m[1]}`);
  }
}

if (exists("index.html")) {
  const home = read("index.html");
  if (/report the problem|does not work, try another|\/p\/contact|note-text/i.test(home) || /report the problem|try another provider/i.test(read("styles.css"))) fail("removed download warning is still present");
}
if (exists("sitemap.xml")) {
  const sm = read("sitemap.xml");
  for (const l of LEGAL) if (!sm.includes("/" + l.replace(".html", "") + "<")) fail(`sitemap is missing ${l}`);
  if (/\.html</.test(sm)) fail("sitemap URLs must be extensionless");
  for (const l of APP) if (sm.includes("/" + l.replace("index.html", ""))  && l !== "index.html" && sm.includes(l)) fail(`sitemap lists noindex page ${l}`);
  if (/tool\.html/.test(sm)) fail("sitemap lists a noindex page");
}

if (exists("robots.txt")) {
  const r = read("robots.txt");
  if (/^Disallow:\s*\S/m.test(r)) fail("robots.txt must not block pages, or crawlers cannot see noindex");
  if (!/^Sitemap: https:\/\/\S+\/sitemap\.xml$/m.test(r)) fail("robots.txt should point to the sitemap");
}
const allCode = [...APP, ...LEGAL, "script.js", "tool.js", "ui.js", "lib.js", "styles.css"].filter(exists).map(read).join("\n");
if (/giscus|comment/i.test(allCode)) fail("comment functionality must not be present");
if (/innerHTML|insertAdjacentHTML|document\.write|eval\(/.test(allCode)) {
  fail("unsafe HTML injection API in site scripts");
}


// External references must be on an explicit allow-list (each one needs a purpose).
const ALLOWED_EXTERNAL = [
  /^https:\/\/github\.com\/itisuniqueofficial-gh\/secure-links\/issues$/,
  /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-[A-Z0-9]+$/,
  /^https:\/\/sl\.itisuniqueofficial\.com\//,
];
for (const page of [...APP, ...LEGAL]) {
  if (!exists(page)) continue;
  const html = read(page);
  for (const m of html.matchAll(/(?:href|src|content)="(https?:\/\/[^"]+)"/g)) {
    if (!ALLOWED_EXTERNAL.some((re) => re.test(m[1]))) fail(`${page}: unexpected external reference ${m[1]}`);
  }
  if (/mailto:/.test(html)) fail(`${page}: unexpected mailto link`);
  if ((html.match(/<header[\s>]/g) || []).length !== 1 || (html.match(/<main[\s>]/g) || []).length !== 1 || (html.match(/<footer[\s>]/g) || []).length !== 1) fail(`${page}: expected one header, main and footer`);
  if (!/<div class="site">/.test(html)) fail(`${page}: not inside the shared .site box`);
  // legal links appear once per page (footer only), not repeated in navigation blocks
  if ((html.match(/aria-label="Legal and information"/g) || []).length !== 1) fail(`${page}: legal navigation must appear once`);
}

// Every class defined in styles.css must be used by a page, script or the Liquid templates.
if (exists("styles.css")) {
  const css = read("styles.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const used = [...APP, ...LEGAL, "script.js", "tool.js", "ui.js"].filter(exists).map(read).join("\n");
  const defined = new Set([...css.matchAll(/\.([a-z][\w-]*)/gi)].map((m) => m[1]).filter((c) => !/^\d/.test(c)));
  for (const cls of defined) {
    // notice-<kind> classes are assembled in script.js as "notice-" + kind
    const dynamic = /^notice-(info|error|warning)$/.test(cls) && new RegExp(`notice\\("${cls.slice(7)}"`).test(used);
    if (!dynamic && !new RegExp(`(^|[^\\w-])${cls}($|[^\\w-])`).test(used)) fail(`styles.css: unused class .${cls}`);
  }
}

if (errors.length) {
  console.error(errors.map((e) => "FAIL " + e).join("\n"));
  process.exit(1);
}
console.log("Site checks passed.");
