"use strict";
// Post-build checks on the generated _site directory: required files exist,
// local references resolve, robots rules and canonical URLs are sane.
const fs = require("node:fs");
const path = require("node:path");

const dir = path.resolve(process.argv[2] || "_site");
const errors = [];
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const fail = (m) => errors.push(m);

for (const f of ["index.html", "tool.html", "404.html", "styles.css", "lib.js", "script.js", "tool.js",
  "comments.js", "map-1.json", "map-2.json", "robots.txt", "sitemap.xml", "favicon.svg", "favicon.ico",
  "apple-touch-icon.png", "social-preview.png", "CNAME"]) {
  if (!fs.existsSync(path.join(dir, f))) fail(`missing ${f}`);
}
for (const f of ["tests", "package.json", "Gemfile", "README.md"]) {
  if (fs.existsSync(path.join(dir, f))) fail(`${f} must not be published`);
}

for (const page of ["index.html", "tool.html", "404.html"]) {
  if (!fs.existsSync(path.join(dir, page))) continue;
  const html = read(page);
  if (/\{\{|\{%/.test(html)) fail(`${page}: unrendered Liquid`);
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail(`${page}: expected exactly one h1`);
  if ((html.match(/<title>/g) || []).length !== 1) fail(`${page}: expected one title`);
  if ((html.match(/rel="canonical"/g) || []).length !== 1) fail(`${page}: expected one canonical`);
  if ((html.match(/name="description"/g) || []).length !== 1) fail(`${page}: expected one description`);
  for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)"/g)) {
    const target = m[1] === "/" ? "index.html" : m[1].slice(1);
    if (!fs.existsSync(path.join(dir, target))) fail(`${page}: broken local reference ${m[1]}`);
  }
}

if (fs.existsSync(path.join(dir, "tool.html")) && !/content="noindex/.test(read("tool.html"))) fail("tool.html must be noindex");
if (fs.existsSync(path.join(dir, "404.html")) && !/content="noindex/.test(read("404.html"))) fail("404.html must be noindex");
if (fs.existsSync(path.join(dir, "index.html")) && /content="noindex/.test(read("index.html"))) fail("index.html must be indexable");
if (fs.existsSync(path.join(dir, "robots.txt")) && /^Disallow:\s*\/\s*$/m.test(read("robots.txt"))) fail("robots.txt blocks the whole site");
if (fs.existsSync(path.join(dir, "sitemap.xml")) && /tool\.html/.test(read("sitemap.xml"))) fail("sitemap lists a noindex page");

if (errors.length) {
  console.error(errors.map((e) => "FAIL " + e).join("\n"));
  process.exit(1);
}
console.log("Site checks passed.");
