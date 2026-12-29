"use strict";
// Source-level guards: things that must never reappear in the repository.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const SKIP = new Set([".git", "node_modules", "_site", ".jekyll-cache", ".serena", ".playwright-mcp", "tests", "Gemfile.lock"]);
const BINARY = /\.(png|ico|woff2?|jpg|jpeg|gif)$/i;

function sources(dir = root, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sources(full, out);
    else if (!BINARY.test(entry.name)) out.push(full);
  }
  return out;
}

const files = sources();

test("the nonexistent apex and www hostnames are never referenced", () => {
  // "sl.itisuniqueofficial.com" is allowed (preceded by a dot); the bare apex, www. and e-mail forms are not.
  const bad = /(^|[^\w.-])(www\.)?itisuniqueofficial\.com/i;
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8");
    assert.ok(!bad.test(text), `${path.relative(root, f)} references a nonexistent domain`);
  }
});

test("removed features do not come back", () => {
  for (const f of files) {
    if (f.endsWith("README.md")) continue;
    const text = fs.readFileSync(f, "utf8");
    assert.ok(!/giscus/i.test(text), `${path.relative(root, f)} mentions Giscus`);
  }
});

test("pages use the shared layouts instead of repeating the page shell", () => {
  for (const f of files.filter((f) => /\.(html|md)$/.test(f) && !/_includes|_layouts|README\.md/.test(f))) {
    const text = fs.readFileSync(f, "utf8");
    assert.ok(!/<!DOCTYPE|<html|<head|<body/i.test(text), `${path.relative(root, f)} repeats the document shell`);
    assert.match(text, /^---\n[\s\S]*?layout: (default|legal)\n/, `${path.relative(root, f)} has no shared layout`);
  }
});

test("no inline styles or event handlers in templates", () => {
  for (const f of files.filter((f) => /\.(html|md)$/.test(f))) {
    const text = fs.readFileSync(f, "utf8");
    assert.ok(!/\sstyle="|\son[a-z]+="/i.test(text), `${path.relative(root, f)} has inline style or handler`);
  }
});
