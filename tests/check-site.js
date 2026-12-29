"use strict";
// Post-build checks on the generated _site directory.
const fs = require("node:fs");
const path = require("node:path");

const dir = path.resolve(process.argv[2] || "_site");
const errors = [];
const exists = (f) => fs.existsSync(path.join(dir, f));
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const fail = (m) => errors.push(m);
const ROBOTS = '<meta name="robots" content="noindex, nofollow">';

for (const f of ["index.html", "tool.html", "404.html", "styles.css", "lib.js", "ui.js", "script.js", "tool.js",
  "icons.svg", "map-1.json", "map-2.json", "robots.txt", "favicon.svg", "favicon.ico",
  "apple-touch-icon.png", "social-preview.png", "CNAME"]) {
  if (!exists(f)) fail(`missing ${f}`);
}
for (const f of ["tests", "package.json", "Gemfile", "README.md", "sitemap.xml"]) {
  if (exists(f)) fail(`${f} must not be published`);
}

for (const f of ["comments.js", "comments.html"]) if (exists(f)) fail(`${f} must not exist`);
const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2190}-\u{21FF}]/u;
for (const f of ["index.html", "tool.html", "404.html", "script.js", "tool.js", "ui.js"]) {
  if (exists(f) && emoji.test(read(f))) fail(`${f}: contains an emoji or symbol character`);
}

for (const page of ["index.html", "tool.html", "404.html"]) {
  if (!exists(page)) continue;
  const html = read(page);
  if (/\{\{|\{%/.test(html)) fail(`${page}: unrendered Liquid`);
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail(`${page}: expected exactly one h1`);
  if ((html.match(/<title>/g) || []).length !== 1) fail(`${page}: expected one title`);
  if ((html.match(/name="description"/g) || []).length !== 1) fail(`${page}: expected one description`);
  if (!html.includes(ROBOTS) || (html.match(/name="robots"/g) || []).length !== 1) fail(`${page}: robots meta must be exactly one "noindex, nofollow"`);
  if (/rel="canonical"|og:url|application\/ld\+json/.test(html)) fail(`${page}: canonical/og:url/JSON-LD conflict with noindex`);
  if (/<img[^>]*src="[^"]*font-?awesome/i.test(html) || /cdnjs|fontawesome\.com\/releases/.test(html)) fail(`${page}: external Font Awesome`);
  if (/\sstyle="/.test(html)) fail(`${page}: inline style attribute`);
  for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)"/g)) {
    const target = m[1] === "/" ? "index.html" : m[1].slice(1);
    if (!exists(target)) fail(`${page}: broken local reference ${m[1]}`);
  }
}

if (exists("robots.txt")) {
  const r = read("robots.txt");
  if (/^Disallow:\s*\S/m.test(r)) fail("robots.txt must not block pages, or crawlers cannot see noindex");
  if (/^Sitemap:/im.test(r)) fail("robots.txt must not advertise a sitemap for noindex pages");
}
const allCode = ["index.html", "tool.html", "404.html", "script.js", "tool.js", "ui.js", "lib.js", "styles.css"].filter(exists).map(read).join("\n");
if (/giscus|comment/i.test(allCode)) fail("comment functionality must not be present");
if (/innerHTML|insertAdjacentHTML|document\.write|eval\(/.test(allCode)) {
  fail("unsafe HTML injection API in site scripts");
}

if (errors.length) {
  console.error(errors.map((e) => "FAIL " + e).join("\n"));
  process.exit(1);
}
console.log("Site checks passed.");
