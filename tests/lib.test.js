"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const SL = require("../lib.js");

// Test helper: the generator no longer produces Base64 links, but old ones must still decode.
const b64 = (s) => Buffer.from(s, "utf8").toString("base64url");
const plainQuery = (file) => {
  const p = new URLSearchParams({ v: "2" });
  for (const k of ["name", "size", "desc", "mg", "gd", "tg"]) if (file[k]) p.set(k, file[k]);
  (file.links || []).forEach((l, i) => { p.set("u" + (i + 1), l.url); if (l.label) p.set("n" + (i + 1), l.label); });
  return p;
};

const MEGA = "50pllDTJ#rpwRtMXCK2qDMEo3wM7f1FA66s_asOSQQLC84s-v92g";
const GD = "1fzXS2M8aLPpcFmtakw35TtCHXuIm4Af5";

test("base64 round-trips unicode, emoji and empty strings", () => {
  for (const s of ["", "Movie Example.mp4", "फ़ाइल 日本語 ñ", "emoji 🎬 test", "a+b/c=d?e&f"]) {
    assert.equal(SL.b64decode(b64(s)), s);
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
  assert.deepEqual(bad.invalid, ["MEGA", "Google Drive", "Telegram"]);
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

test("legacy v2 plain URLs still decode special and Unicode characters", () => {
  const file = { name: "Ünï & <name>?=#/ फ़ाइल 🎬.zip", size: "1 GB", desc: "a+b c%20d", mg: MEGA, gd: GD, tg: "t_1" };
  const req = SL.resolveRequest(plainQuery(file));
  assert.equal(req.kind, "inline");
  assert.deepEqual(req.file, file);
});

test("legacy Base64 URLs still resolve", () => {
  const q = new URLSearchParams({ name: b64("Old.zip"), size: b64("1 GB"), mg: b64(MEGA) });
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
  assert.equal(SL.guessProvider("files.example.org").label, ""); // unknown hosts are never named after the address
});

test("classifySource routes known providers and custom URLs", () => {
  assert.equal(SL.classifySource("https://mega.nz/file/" + MEGA).type, "mg");
  assert.equal(SL.classifySource(`https://drive.google.com/file/d/${GD}/view`).type, "gd");
  assert.equal(SL.classifySource("https://t.me/reportcloudstorage_bot?start=x1").type, "tg");
  assert.equal(SL.classifySource(GD).type, "gd");
  assert.equal(SL.classifySource("https://mega.nz/file/abcdefgh").type, "custom"); // no key: kept as given
  assert.equal(SL.classifySource(`https://drive.google.com/drive/folders/${GD}`).type, "custom");
  const c = SL.classifySource("https://example.org/f?a=1&b=%20");
  assert.deepEqual([c.type, c.url, c.label], ["custom", "https://example.org/f?a=1&b=%20", ""]);
  for (const bad of ["javascript:alert(1)", "data:text/plain,x", "not a url!", "http://example.org"]) assert.ok(SL.classifySource(bad).error, bad);
});

test("custom links (legacy plain URL) keep names, Unicode and special characters with names, Unicode and special characters", () => {
  const links = [
    { url: "https://example.org/a?x=1&y=%C3%BC#top", label: "Mirror \u2460 \u00fc" },
    { url: "https://dropbox.com/s/q?dl=1", label: "" },
  ];
  const file = { name: "n", size: "1 GB", desc: "d", mg: MEGA, links };
  const req = SL.resolveRequest(plainQuery(file));
  assert.equal(req.kind, "inline");
  assert.deepEqual(req.file.links, links);
  const built = SL.buildLinks(req.file);
  assert.deepEqual(built.invalid, []);
  assert.deepEqual(built.links.map((l) => [l.text, l.href]), [
    ["Download from MEGA", "https://mega.nz/file/" + MEGA],
    ["Download from Mirror \u2460 \u00fc", links[0].url],
    ["Download from Dropbox", links[1].url],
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

// ---- Encrypted links ----

const FILE = {
  name: "हैप्पी फ़ाइल क्ष ① 🎬 मराठी.mp4", size: "1.2 GB", desc: "वर्णन: <b>&amp;</b> \"q\" #1?x=y&z",
  mg: MEGA, gd: GD, tg: "tg_1",
  links: [{ url: "https://example.org/a%20b?x=1&y=%E2%9C%93#frag", label: "Mirror ①" }, { url: "https://dropbox.com/s/q?dl=1", label: "" }],
};
const BASE = "https://sl.example.test/";

test("encrypt/decrypt round-trips Hindi, Marathi, symbols and reserved characters", async () => {
  const enc = await SL.encryptFile(FILE);
  assert.deepEqual(await SL.decryptFile(enc.token, enc.key), FILE);
});

test("generated URL has only an opaque token and a fragment key", async () => {
  const enc = await SL.encryptFile(FILE);
  const url = SL.buildEncryptedUrl(BASE, enc);
  const u = new URL(url);
  assert.deepEqual([...u.searchParams.keys()], ["d"]);
  assert.match(u.search, /^\?d=[A-Za-z0-9_-]+$/);
  assert.match(u.hash, /^#k=[A-Za-z0-9_-]{43}$/);
  assert.ok(!url.includes("%")); // no percent-encoding needed
  const decoded = decodeURIComponent(url);
  for (const secret of ["mega.nz", "example.org", "dropbox", "mp4", "1.2", "Mirror", MEGA, GD, "tg_1"]) {
    assert.ok(!decoded.includes(secret), secret);
  }
  const req = SL.resolveRequest(u.searchParams, u.hash);
  assert.equal(req.kind, "encrypted");
  assert.deepEqual(await SL.decryptFile(req.token, req.key), FILE);
});

test("every link gets a fresh random key and nonce", async () => {
  const a = await SL.encryptFile(FILE);
  const b = await SL.encryptFile(FILE);
  assert.notEqual(a.key, b.key);
  assert.notEqual(a.token, b.token);
  const nonce = (t) => Buffer.from(t, "base64url").subarray(1, 13).toString("hex");
  assert.notEqual(nonce(a.token), nonce(b.token));
  assert.equal(Buffer.from(a.key, "base64url").length, 32); // AES-256
});

test("wrong, truncated and malformed keys are rejected", async () => {
  const a = await SL.encryptFile(FILE);
  const b = await SL.encryptFile(FILE);
  for (const key of [b.key, a.key.slice(0, -1), a.key + "A", "", "!!!", null, undefined]) {
    await assert.rejects(SL.decryptFile(a.token, key), (e) => e.kind === "invalid", String(key));
  }
});

test("every single-byte modification of the token is rejected", async () => {
  const enc = await SL.encryptFile(FILE);
  const bytes = Buffer.from(enc.token, "base64url");
  for (let i = 0; i < bytes.length; i++) {
    const copy = Buffer.from(bytes);
    copy[i] ^= 0x01;
    await assert.rejects(SL.decryptFile(copy.toString("base64url"), enc.key), (e) => e.kind === "invalid", "byte " + i);
  }
});

test("truncated, extended and garbage tokens are rejected", async () => {
  const enc = await SL.encryptFile(FILE);
  for (const t of [enc.token.slice(0, 10), enc.token.slice(0, -4), enc.token + "AAAA", "", "x", "!!!!", "A".repeat(30), "A".repeat(13000), null]) {
    await assert.rejects(SL.decryptFile(t, enc.key), (e) => e.kind === "invalid", String(t).slice(0, 12));
  }
});

test("authentic payloads with invalid content are rejected", async () => {
  // Encrypt arbitrary JSON with the real algorithm to prove validation happens after authentication.
  const encryptRaw = async (json, version = 2) => {
    const keyBytes = crypto.getRandomValues(new Uint8Array(32));
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, additionalData: new Uint8Array([version]) }, key, new TextEncoder().encode(json)));
    return { token: Buffer.concat([Buffer.from([version]), nonce, ct]).toString("base64url"), key: Buffer.from(keyBytes).toString("base64url") };
  };
  for (const json of ["not json", "[]", "null", '{"n":5}', '{"l":"x"}', '{"l":[[1,2]]}', '{"l":[["https://a.example.org"]]}', '{"n":"' + "a".repeat(300) + '"}']) {
    const e = await encryptRaw(json);
    await assert.rejects(SL.decryptFile(e.token, e.key), (err) => err.kind === "invalid", json.slice(0, 20));
  }
  const ok = await encryptRaw('{"n":"Hi","s":"1 GB","d":"x","l":[["https://a.example.org/",""]]}');
  assert.equal((await SL.decryptFile(ok.token, ok.key)).name, "Hi");
  // An unknown version byte is refused even when authentic
  const v9 = await encryptRaw('{"n":"Hi"}', 9);
  await assert.rejects(SL.decryptFile(v9.token, v9.key), (e) => e.kind === "invalid");
});

test("decompression bombs are refused", async () => {
  const keyBytes = crypto.getRandomValues(new Uint8Array(32));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const big = new TextEncoder().encode('{"n":"' + "a".repeat(SL.CONFIG.maxPlain * 4) + '"}');
  const stream = new Blob([big]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  assert.ok(compressed.length < 4000, "highly compressible");
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, additionalData: new Uint8Array([1]) }, key, compressed));
  const token = Buffer.concat([Buffer.from([1]), nonce, ct]).toString("base64url");
  await assert.rejects(SL.decryptFile(token, Buffer.from(keyBytes).toString("base64url")), (e) => e.kind === "invalid");
});

test("oversized input is refused at generation time", async () => {
  await assert.rejects(SL.encryptFile({ name: "n", size: "1 GB", desc: "d".repeat(70000) }), (e) => e.kind === "toolarge");
  // many long links still encrypt, but the generator refuses the resulting address (see maxGeneratedLength)
  const links = Array.from({ length: 25 }, (_, i) => ({ url: `https://e${i}.example.org/` + require("node:crypto").randomBytes(1400).toString("base64url") }));
  const enc = await SL.encryptFile({ name: "n", size: "1 GB", desc: "d", links });
  assert.ok(SL.buildEncryptedUrl(BASE, enc).length > SL.CONFIG.maxGeneratedLength);
});

test("compression keeps links short", async () => {
  const enc = await SL.encryptFile({ name: "Movie Example.mp4", size: "1.2 GB", desc: "1080p BluRay", mg: MEGA, gd: GD });
  assert.ok(SL.buildEncryptedUrl(BASE, enc).length < 330, String(SL.buildEncryptedUrl(BASE, enc).length));
});

test("request resolution for encrypted, missing-key and legacy links", async () => {
  const p = (q, h) => SL.resolveRequest(new URLSearchParams(q), h);
  assert.equal(p("d=abc", "").reason, "key");
  assert.equal(p("d=abc", "#x=1").reason, "key");
  assert.equal(p("d=abc", "#k=").reason, "key");
  assert.equal(p("d=a%20b", "#k=AAAA").reason, "token");
  assert.equal(p("d=" + "a".repeat(12001), "#k=AAAA").reason, "token");
  assert.equal(p("d=abc", "#k=AAAA").kind, "encrypted");
  // d takes precedence over any other parameter
  assert.equal(p("d=abc&id=file1&name=x", "#k=AAAA").kind, "encrypted");
  assert.equal(p("id=file1", "").kind, "map");
});

test("buttons show provider names, never destination URLs", async () => {
  const built = SL.buildLinks({
    mg: MEGA, gd: GD, tg: "tg_1",
    links: [
      { url: "https://files.example.org/secret/path.zip", label: "" },
      { url: "https://files.example.org/other.zip", label: "https://files.example.org/other.zip" },
      { url: "https://dropbox.com/s/q", label: "" },
      { url: "https://x.example.org/a", label: "Mirror 2" },
    ],
  });
  assert.deepEqual(built.links.map((l) => l.text), [
    "Download from MEGA", "Download from Google Drive", "Download from Telegram",
    "Custom Download 1", "Custom Download 2", "Download from Dropbox", "Download from Mirror 2",
  ]);
  for (const l of built.links) {
    assert.ok(!/https?:|example\.org|\//i.test(l.text), l.text);
    assert.ok(l.label && l.icon && l.href.startsWith("https://"));
  }
});

test("map records and opaque ids", () => {
  const id = SL.newRecordId();
  assert.match(id, /^[A-Za-z0-9_-]{16}$/);
  assert.notEqual(id, SL.newRecordId());
  const rec = SL.toMapRecord(FILE);
  assert.deepEqual(Object.keys(rec), ["name", "size", "desc", "mg", "gd", "tg", "links"]);
  assert.deepEqual(rec.links[1], { url: "https://dropbox.com/s/q?dl=1" });
  // a generated record is displayed correctly through the normal map path
  const built = SL.buildLinks(rec);
  assert.equal(built.links.length, 5);
  assert.deepEqual(built.invalid, []);
});
