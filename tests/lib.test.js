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
