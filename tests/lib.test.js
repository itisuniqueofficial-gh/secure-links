"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const SL = require("../lib.js");

const MEGA = "50pllDTJ#rpwRtMXCK2qDMEo3wM7f1FA66s_asOSQQLC84s-v92g";
const GD = "1fzXS2M8aLPpcFmtakw35TtCHXuIm4Af5";

test("base64 round-trips unicode, emoji and empty strings", () => {
  for (const s of ["", "Movie Example.mp4", "फ़ाइल 日本語 ñ", "emoji 🎬 test", "a+b/c=d?e&f"]) {
    assert.equal(SL.b64decode(SL.b64encode(s)), s);
  }
});

test("base64 decoder accepts standard, padded and URL-safe input", () => {
  assert.equal(SL.b64decode("SGVsbG8="), "Hello");
  assert.equal(SL.b64decode("SGVsbG8"), "Hello");
  assert.equal(SL.b64decode("4pyT"), "\u2713");
  assert.equal(SL.b64decode("-_-_"), null); // bytes are not valid UTF-8
});

test("base64 decoder rejects malformed values instead of guessing", () => {
  for (const bad of ["!!!", "a", "SGVs bG8", "%%%%", null, undefined, 5]) {
    assert.equal(SL.b64decode(bad), null, String(bad));
  }
});

test("mega parser", () => {
  assert.equal(SL.parseMega(MEGA), MEGA);
  assert.equal(SL.parseMega("https://mega.nz/file/" + MEGA), MEGA);
  assert.equal(SL.parseMega("https://mega.nz/#!50pllDTJ!rpwRtMXCK2qDMEo3wM7f1FA66s_asOSQQLC84s-v92g"), MEGA);
  for (const bad of ["", "zyx987654321", "50pllDTJ", "https://evil.example/file/" + MEGA,
    "https://mega.nz.evil.example/file/" + MEGA, "javascript:alert(1)", "https://mega.nz/folder/" + MEGA, "ab#cd"]) {
    assert.equal(SL.parseMega(bad), null, bad);
  }
});

test("google drive parser", () => {
  assert.equal(SL.parseDrive(GD), GD);
  assert.equal(SL.parseDrive(`https://drive.google.com/file/d/${GD}/view?usp=sharing`), GD);
  assert.equal(SL.parseDrive(`https://drive.google.com/uc?export=download&id=${GD}`), GD);
  assert.equal(SL.parseDrive(`https://drive.google.com/open?id=${GD}`), GD);
  for (const bad of ["", "short", `https://drive.google.com/drive/folders/${GD}`, `https://evil.example/file/d/${GD}`,
    "javascript:alert(1)", GD + "&x=<script>"]) {
    assert.equal(SL.parseDrive(bad), null, bad);
  }
});

test("telegram parser", () => {
  assert.equal(SL.parseTelegram("tgfile456"), "tgfile456");
  assert.equal(SL.parseTelegram("?tgfile456"), "tgfile456");
  assert.equal(SL.parseTelegram("start=tgfile456"), "tgfile456");
  assert.equal(SL.parseTelegram("https://t.me/reportcloudstorage_bot?start=abc_1"), "abc_1");
  for (const bad of ["", "a b", "x".repeat(65), "https://t.me/other_bot?start=abc", "https://evil.example/reportcloudstorage_bot?start=a", "a&b=c"]) {
    assert.equal(SL.parseTelegram(bad), null, bad);
  }
});

test("buildLinks produces only provider URLs and reports invalid values", () => {
  const r = SL.buildLinks({ mg: MEGA, gd: GD, tg: "tgfile456" });
  assert.deepEqual(r.invalid, []);
  assert.deepEqual(r.links.map((l) => l.href), [
    "https://mega.nz/file/" + MEGA,
    "https://drive.google.com/uc?export=download&id=" + GD,
    "https://t.me/reportcloudstorage_bot?start=tgfile456",
  ]);
  const bad = SL.buildLinks({ mg: "javascript:alert(1)", gd: 5, tg: "a b" });
  assert.equal(bad.links.length, 0);
  assert.deepEqual(bad.invalid, ["Mega", "Google Drive", "Telegram"]);
  assert.deepEqual(SL.buildLinks({}), { links: [], invalid: [] });
});

test("map lookup ignores inherited properties", () => {
  const map = { a: { name: "x" }, b: [], c: null };
  assert.deepEqual(SL.lookupFile(map, "a"), { name: "x" });
  for (const id of ["b", "c", "constructor", "__proto__", "toString", "missing"]) {
    assert.equal(SL.lookupFile(map, id), null, id);
  }
  assert.equal(SL.isValidMap([]), false);
  assert.equal(SL.isValidMap(null), false);
  assert.equal(SL.isValidMap({}), true);
});

test("shipped map files are valid JSON objects", () => {
  const root = path.join(__dirname, "..");
  for (const f of fs.readdirSync(root).filter((n) => /^map-\d+\.json$/.test(n))) {
    const data = JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
    assert.ok(SL.isValidMap(data), f);
    for (const [id, file] of Object.entries(data)) {
      assert.ok(SL.lookupFile(data, id), `${f}:${id} is not an object`);
      for (const k of ["name", "size", "desc"]) assert.equal(typeof file[k], "string", `${f}:${id}.${k}`);
    }
  }
});

test("map-1 file1 has valid links for every provider it defines", () => {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "map-1.json"), "utf8"));
  const r = SL.buildLinks(data.file1);
  assert.deepEqual(r.invalid, []);
  assert.equal(r.links.length, 2);
});

test("size normalization", () => {
  assert.equal(SL.normalizeSize("1.2gb"), "1.2 GB");
  assert.equal(SL.normalizeSize(" 500   MB "), "500 MB");
  assert.equal(SL.normalizeSize("5 mib"), "5 MiB");
  for (const bad of ["", "big", "12", "GB", "1.2.3 GB", "-5 MB", "1 XB", "<b>1</b> GB"]) assert.equal(SL.normalizeSize(bad), null, bad);
});

test("cleanText strips control characters and collapses whitespace", () => {
  assert.equal(SL.cleanText("  a \n\t b\u0000c  "), "a b c");
  assert.equal(SL.cleanText(null), "");
});

test("v2 URLs round-trip special and Unicode characters", () => {
  const file = { name: "Ünï & <name>?=#/ फ़ाइल 🎬.zip", size: "1 GB", desc: "a+b c%20d", mg: MEGA, gd: GD, tg: "t_1" };
  const url = SL.buildFileUrl("https://example.test/", file);
  assert.ok(url.startsWith("https://example.test/?v=2&name="));
  const req = SL.resolveRequest(new URL(url).searchParams);
  assert.equal(req.kind, "inline");
  assert.deepEqual(req.file, file);
});

test("legacy Base64 URLs still resolve", () => {
  const q = new URLSearchParams({ name: SL.b64encode("Old.zip"), size: SL.b64encode("1 GB"), mg: SL.b64encode(MEGA) });
  const req = SL.resolveRequest(q);
  assert.equal(req.kind, "inline");
  assert.equal(req.file.name, "Old.zip");
  assert.equal(req.file.mg, MEGA);
  // standard (padded) Base64 as produced by the previous generator
  assert.equal(SL.resolveRequest(new URLSearchParams("name=" + encodeURIComponent(Buffer.from("A b").toString("base64")))).file.name, "A b");
});

test("resolveRequest handles ids, maps and bad input", () => {
  assert.deepEqual(SL.resolveRequest(new URLSearchParams("")), { kind: "none" });
  assert.deepEqual(SL.resolveRequest(new URLSearchParams("id=file1")), { kind: "map", map: "1", id: "file1" });
  assert.deepEqual(SL.resolveRequest(new URLSearchParams("2&id=x")), { kind: "map", map: "2", id: "x" });
  assert.equal(SL.resolveRequest(new URLSearchParams("12345&id=x")).kind, "invalid");
  assert.equal(SL.resolveRequest(new URLSearchParams("name=!!!")).kind, "invalid");
  // first duplicate wins; unknown parameters are ignored
  assert.equal(SL.resolveRequest(new URLSearchParams("v=2&name=A&name=B&evil=<script>")).file.name, "A");
});

test("custom URL validation accepts public https and rejects everything else", () => {
  const ok = ["https://dropbox.com/s/abc/file.zip?dl=1&x=%20y#frag", "https://files.example.org/a/b%2Fc?token=a+b&u=%E2%9C%93"];
  for (const u of ok) assert.equal(SL.checkCustomUrl(u).url, u, u); // kept byte-for-byte
  for (const bad of ["", "javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<script>1</script>", "vbscript:x", "file:///etc/passwd",
    "http://example.com/a", "ftp://example.com/a", "//example.com/a", "example.com/a", "https://", "https://localhost/a", "https://127.0.0.1/a",
    "https://[::1]/a", "https://user:pw@example.com/a", "https://exa mple.com/a", "https://example.com/a b", "https://nodot/a",
    "https://example.com/" + "a".repeat(2100)]) {
    assert.ok(SL.checkCustomUrl(bad).error, bad);
  }
});

test("provider names are guessed from the host", () => {
  assert.deepEqual(SL.guessProvider("www.dropbox.com").label, "Dropbox");
  assert.equal(SL.guessProvider("files.example.org").label, "files.example.org");
  assert.equal(SL.guessProvider("www.example.org").label, "example.org");
});

test("classifySource routes known providers and custom URLs", () => {
  assert.equal(SL.classifySource("https://mega.nz/file/" + MEGA).type, "mg");
  assert.equal(SL.classifySource(`https://drive.google.com/file/d/${GD}/view`).type, "gd");
  assert.equal(SL.classifySource("https://t.me/reportcloudstorage_bot?start=x1").type, "tg");
  assert.equal(SL.classifySource(GD).type, "gd");
  assert.equal(SL.classifySource("https://mega.nz/file/abcdefgh").type, "custom"); // no key: kept as given
  assert.equal(SL.classifySource(`https://drive.google.com/drive/folders/${GD}`).type, "custom");
  const c = SL.classifySource("https://example.org/f?a=1&b=%20");
  assert.deepEqual([c.type, c.url, c.label], ["custom", "https://example.org/f?a=1&b=%20", "example.org"]);
  for (const bad of ["javascript:alert(1)", "data:text/plain,x", "not a url!", "http://example.org"]) assert.ok(SL.classifySource(bad).error, bad);
});

test("custom links round-trip through the URL with names, Unicode and special characters", () => {
  const links = [
    { url: "https://example.org/a?x=1&y=%C3%BC#top", label: "Mirror \u2460 \u00fc" },
    { url: "https://dropbox.com/s/q?dl=1", label: "" },
  ];
  const file = { name: "n", size: "1 GB", desc: "d", mg: MEGA, links };
  const url = SL.buildFileUrl("https://example.test/", file);
  const req = SL.resolveRequest(new URL(url).searchParams);
  assert.equal(req.kind, "inline");
  assert.deepEqual(req.file.links, links);
  const built = SL.buildLinks(req.file);
  assert.deepEqual(built.invalid, []);
  assert.deepEqual(built.links.map((l) => [l.label, l.href]), [
    ["Mega", "https://mega.nz/file/" + MEGA],
    ["Mirror \u2460 \u00fc", links[0].url],
    ["Dropbox", links[1].url],
  ]);
});

test("unsafe or malformed custom links in a URL or map are never rendered", () => {
  const built = SL.buildLinks({ links: [{ url: "javascript:alert(1)", label: "x" }, { url: "https://ok.example.org/a" }, null, "str", { url: 5 }] });
  assert.deepEqual(built.links.map((l) => l.href), ["https://ok.example.org/a"]);
  assert.equal(built.invalid.length, 4);
  const req = SL.resolveRequest(new URLSearchParams("v=2&name=A&u1=javascript%3Aalert(1)&n1=Evil&u2=https%3A%2F%2Fok.example.org%2F"));
  assert.deepEqual(SL.buildLinks(req.file).links.map((l) => l.href), ["https://ok.example.org/"]);
  // legacy (non-v2) links ignore custom parameters
  assert.equal(SL.resolveRequest(new URLSearchParams("name=QQ&u1=https%3A%2F%2Fa.example.org")).file.links, undefined);
});

test("custom link count is capped", () => {
  const links = Array.from({ length: 40 }, (_, i) => ({ url: `https://e${i}.example.org/` }));
  assert.equal(SL.buildLinks({ links }).links.length, SL.CONFIG.maxLinks);
});
