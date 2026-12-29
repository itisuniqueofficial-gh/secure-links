/*
 * Shared logic for the viewer (script.js) and the generator (tool.js):
 * site configuration, Base64 helpers and download-provider validation.
 * Loaded as a plain script in the browser and via require() in tests.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SecureLinks = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CONFIG = {
    telegramBot: "reportcloudstorage_bot",
    // Base64 query keys accepted by the viewer, in generator output order.
    queryKeys: ["name", "size", "desc", "mg", "gd", "tg"],
    // Legacy link formats that are still decoded: plain parameters with "v=2",
    // and Base64 values without "v".
    legacyPlainVersion: "2",
    maxName: 200,
    maxDesc: 500,
    maxLabel: 40,
    maxLinks: 25, // custom download URLs per file
    maxUrlLength: 2048,
    maxGeneratedLength: 8000, // keeps shareable links within what chat apps and servers accept
    maxToken: 12000, // characters in the ?d= token
    maxPlain: 65536, // bytes of serialized data, before and after decompression
  };

  // ---- Base64 (UTF-8 safe, standard and URL-safe alphabets) ----

  /** Binary <-> URL-safe Base64 without padding. b64urlToBytes returns null for invalid input. */
  function bytesToB64url(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function b64urlToBytes(value) {
    if (typeof value !== "string" || !/^[A-Za-z0-9_-]*$/.test(value) || value.length % 4 === 1) return null;
    var s = value.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  /** Returns the decoded string, or null when the value is not valid Base64/UTF-8. */
  function b64decode(value) {
    if (typeof value !== "string") return null;
    var s = value.trim().replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
    if (!/^[A-Za-z0-9+/]*$/.test(s) || s.length % 4 === 1) return null;
    while (s.length % 4) s += "=";
    try {
      var bin = atob(s);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch (e) {
      return null;
    }
  }

  // ---- Providers ----
  // Each parser accepts a bare identifier or a pasted provider URL and returns
  // the canonical stored value, or null when the input is not valid.

  var MEGA_ID = /^[A-Za-z0-9_-]{8}$/;
  var MEGA_KEY = /^[A-Za-z0-9_-]{22,64}$/;
  var DRIVE_ID = /^[A-Za-z0-9_-]{20,100}$/;
  var TG_PARAM = /^[A-Za-z0-9_-]{1,64}$/;

  function parseUrl(input) {
    if (!/^https?:\/\//i.test(input)) return null;
    try {
      return new URL(input);
    } catch (e) {
      return null;
    }
  }

  /** Canonical form: "FILEID#KEY". */
  function parseMega(input) {
    var v = String(input || "").trim();
    if (!v) return null;
    var id, key;
    if (/^https?:\/\//i.test(v)) {
      var u = parseUrl(v);
      if (!u || !/^(www\.)?mega\.nz$/i.test(u.hostname)) return null;
      var hash = u.hash.replace(/^#/, "");
      var m = u.pathname.match(/^\/file\/([^/]+)$/);
      if (m) {
        id = m[1];
        key = hash;
      } else {
        var legacy = hash.match(/^!([^!]+)!(.+)$/); // https://mega.nz/#!ID!KEY
        if (!legacy) return null;
        id = legacy[1];
        key = legacy[2];
      }
    } else {
      var parts = v.split("#");
      if (parts.length !== 2) return null;
      id = parts[0];
      key = parts[1];
    }
    return MEGA_ID.test(id) && MEGA_KEY.test(key) ? id + "#" + key : null;
  }

  function parseDrive(input) {
    var v = String(input || "").trim();
    if (!v) return null;
    if (!/^https?:\/\//i.test(v)) return DRIVE_ID.test(v) ? v : null;
    var u = parseUrl(v);
    if (!u || !/^(drive|docs)\.google\.com$/i.test(u.hostname)) return null;
    var m = u.pathname.match(/\/file\/d\/([^/]+)/);
    var id = m ? m[1] : u.searchParams.get("id");
    return id && DRIVE_ID.test(id) ? id : null;
  }

  /** Accepts the start parameter, "start=PARAM", or https://t.me/<bot>?start=PARAM. */
  function parseTelegram(input) {
    var v = String(input || "").trim().replace(/^\?/, "");
    if (!v) return null;
    if (/^https?:\/\//i.test(v)) {
      var u = parseUrl(v);
      if (!u || !/^(www\.)?(t|telegram)\.me$/i.test(u.hostname)) return null;
      if (u.pathname.replace(/^\/|\/$/g, "").toLowerCase() !== CONFIG.telegramBot) return null;
      v = u.searchParams.get("start") || "";
    } else if (/^start=/i.test(v)) {
      v = v.slice(6);
    }
    return TG_PARAM.test(v) ? v : null;
  }

  var PROVIDERS = {
    mg: {
      label: "MEGA",
      icon: "cloud-arrow-down",
      parse: parseMega,
      url: function (v) {
        var p = v.split("#");
        return "https://mega.nz/file/" + p[0] + "#" + p[1];
      },
    },
    gd: {
      label: "Google Drive",
      icon: "google-drive",
      parse: parseDrive,
      url: function (v) {
        return "https://drive.google.com/uc?export=download&id=" + encodeURIComponent(v);
      },
    },
    tg: {
      label: "Telegram",
      icon: "telegram",
      parse: parseTelegram,
      url: function (v) {
        return "https://t.me/" + CONFIG.telegramBot + "?start=" + encodeURIComponent(v);
      },
    },
  };

  // ---- Custom download URLs ----

  var KNOWN_HOSTS = [
    [/(^|\.)mega\.(nz|io)$/, "MEGA", "cloud-arrow-down"],
    [/^(drive|docs)\.google\.com$/, "Google Drive", "google-drive"],
    [/^(t|telegram)\.me$/, "Telegram", "telegram"],
    [/(^|\.)dropbox\.com$/, "Dropbox", "download"],
    [/^(onedrive\.live\.com|1drv\.ms)$/, "OneDrive", "download"],
    [/(^|\.)mediafire\.com$/, "MediaFire", "download"],
    [/(^|\.)pixeldrain\.com$/, "Pixeldrain", "download"],
    [/(^|\.)gofile\.io$/, "Gofile", "download"],
    [/^(www\.)?github\.com$/, "GitHub", "download"],
  ];

  /** Provider name and icon for a hostname; label is "" for hosts that are not recognised. */
  function guessProvider(hostname) {
    var h = String(hostname || "").toLowerCase();
    for (var i = 0; i < KNOWN_HOSTS.length; i++) {
      if (KNOWN_HOSTS[i][0].test(h)) return { label: KNOWN_HOSTS[i][1], icon: KNOWN_HOSTS[i][2] };
    }
    return { label: "", icon: "download" }; // unknown hosts get a numbered generic name, never the address
  }

  /**
   * Validates a custom download address. Only public https:// destinations
   * are accepted. The text is kept exactly as entered (after trimming) so
   * query strings and encodings are never rewritten.
   * Returns { url, provider } or { error }.
   */
  function checkCustomUrl(input) {
    var v = String(input == null ? "" : input).trim();
    if (!v) return { error: "Enter a download address." };
    if (v.length > CONFIG.maxUrlLength) return { error: "This address is too long." };
    if (/\s/.test(v)) return { error: "The address contains spaces. Write them as %20." };
    if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https:\/\//i.test(v)) {
      return { error: /^http:\/\//i.test(v) ? "Use a secure https:// address." : "Only https:// addresses are allowed." };
    }
    var u = parseUrl(v);
    if (!u || u.protocol !== "https:") return { error: "Enter a full address starting with https://." };
    if (u.username || u.password) return { error: "Addresses that contain a username or password are not allowed." };
    var host = u.hostname;
    if (host.indexOf(".") < 1 || /^\[/.test(host) || /^\d+(\.\d+){3}$/.test(host) || /(^|\.)(localhost|local|internal)$/.test(host)) {
      return { error: "Enter a public website address." };
    }
    return { url: v, provider: guessProvider(host) };
  }

  /**
   * Classifies one generator input. Known providers are recognised and stored
   * in their dedicated fields; everything else valid is a custom https URL.
   * Returns { type: "mg"|"gd"|"tg"|"custom", value, label, icon, href } or { error }.
   */
  function classifySource(input) {
    var v = String(input || "").trim();
    var p;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) {
      // Bare values: Mega "ID#KEY", "start=VALUE", a Drive file ID, or a short Telegram value.
      var bare = v.indexOf("#") > -1 ? ["mg", parseMega(v)]
        : /^start=/i.test(v) || (TG_PARAM.test(v) && !DRIVE_ID.test(v)) ? ["tg", parseTelegram(v)]
        : ["gd", parseDrive(v)];
      if (!bare[1]) return { error: "Enter a full address starting with https://." };
      p = PROVIDERS[bare[0]];
      return { type: bare[0], value: bare[1], label: p.label, icon: p.icon, href: p.url(bare[1]) };
    }
    var check = checkCustomUrl(v);
    if (check.error) return check;
    var known = { "MEGA": ["mg", parseMega], "Google Drive": ["gd", parseDrive], "Telegram": ["tg", parseTelegram] }[check.provider.label];
    var value = known && known[1](v);
    if (value) {
      p = PROVIDERS[known[0]];
      return { type: known[0], value: value, label: p.label, icon: p.icon, href: p.url(value) };
    }
    return { type: "custom", url: check.url, label: check.provider.label, icon: check.provider.icon, href: check.url };
  }

  /** True for text that looks like a web address; such text is never used as a button label. */
  function looksLikeUrl(text) {
    return /:\/\/|^www\.|\.[a-z]{2,}\/\S/i.test(text);
  }

  /**
   * Validates the provider fields of a file record.
   * Returns { links: [{key,label,text,icon,href}], invalid: [label] }.
   * "text" is the visible button caption; the destination URL is never shown.
   * Nothing is fabricated: invalid values are reported, never turned into links.
   */
  function buildLinks(file) {
    var links = [];
    var invalid = [];
    Object.keys(PROVIDERS).forEach(function (key) {
      var raw = file[key];
      if (raw == null || raw === "") return;
      var p = PROVIDERS[key];
      var value = typeof raw === "string" ? p.parse(raw) : null;
      if (value) links.push({ key: key, label: p.label, text: "Download from " + p.label, icon: p.icon, href: p.url(value) });
      else invalid.push(p.label);
    });
    var custom = Array.isArray(file.links) ? file.links.slice(0, CONFIG.maxLinks) : [];
    var unnamed = 0;
    custom.forEach(function (item) {
      var c = item && typeof item === "object" ? checkCustomUrl(item.url) : { error: "invalid" };
      var typed = cleanText(item && item.label).slice(0, CONFIG.maxLabel);
      if (looksLikeUrl(typed)) typed = "";
      var label = typed || (c.provider && c.provider.label);
      var fallback = label ? "" : "Custom Download " + ++unnamed;
      if (c.error) {
        invalid.push(label || fallback);
        return;
      }
      links.push({ key: "custom", label: label || fallback, text: label ? "Download from " + label : fallback, icon: c.provider.icon, href: c.url });
    });
    return { links: links, invalid: invalid };
  }

  // ---- Text and size fields ----

  /** Trims, collapses whitespace and drops control characters. Returns "" for non-strings. */
  function cleanText(value) {
    if (typeof value !== "string") return "";
    return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  }

  /** "1.2gb" -> "1.2 GB". Returns null when the value is not a plain size. */
  function normalizeSize(input) {
    var m = cleanText(input).match(/^(\d{1,6}(?:\.\d{1,3})?)\s*(B|[KMGTP]i?B)$/i);
    if (!m) return null;
    var unit = m[2].toUpperCase();
    if (unit.length === 3) unit = unit.charAt(0) + "iB";
    return m[1] + " " + unit;
  }

  // ---- Encrypted links ----
  // Format: <base>/?d=TOKEN#k=KEY
  //   TOKEN = base64url( version(1) | nonce(12) | AES-256-GCM ciphertext+tag )
  //   version 1: payload is deflate-raw compressed JSON; version 2: uncompressed JSON
  //   (used only when the browser has no CompressionStream).
  //   The version byte is authenticated as additional data.
  //   KEY   = base64url( 32 random bytes ), unique per link, kept in the fragment
  //   so it is not sent to the server in the HTTP request.
  // Anyone holding the complete link can read it: this hides the data from the
  // query string, server logs and casual inspection. It is not access control.

  var V_COMPRESSED = 1;
  var V_PLAIN = 2;
  var NONCE_BYTES = 12;
  var KEY_BYTES = 32;

  function fail(kind) {
    var e = new Error(kind);
    e.kind = kind; // "unsupported" | "toolarge" | "invalid"
    return e;
  }

  function getSubtle() {
    var c = typeof crypto !== "undefined" ? crypto : null;
    if (!c || !c.subtle || !c.getRandomValues) throw fail("unsupported");
    return c;
  }

  /** Short property names keep the plaintext small before compression. */
  function packFile(file) {
    var o = {};
    [["n", "name"], ["s", "size"], ["d", "desc"], ["m", "mg"], ["g", "gd"], ["t", "tg"]].forEach(function (pair) {
      if (file[pair[1]]) o[pair[0]] = file[pair[1]];
    });
    if (file.links && file.links.length) {
      o.l = file.links.map(function (item) { return [item.url, item.label || ""]; });
    }
    return o;
  }

  /** Validates decrypted data field by field. Returns a file object or null. */
  function unpackFile(o) {
    if (o === null || typeof o !== "object" || Array.isArray(o)) return null;
    var file = {};
    var texts = [["n", "name", CONFIG.maxName], ["s", "size", 40], ["d", "desc", CONFIG.maxDesc], ["m", "mg", 200], ["g", "gd", 200], ["t", "tg", 200]];
    for (var i = 0; i < texts.length; i++) {
      var v = o[texts[i][0]];
      if (v === undefined) continue;
      if (typeof v !== "string" || v.length > texts[i][2]) return null;
      if (v) file[texts[i][1]] = texts[i][1] === "name" || texts[i][1] === "size" || texts[i][1] === "desc" ? cleanText(v) : v;
    }
    if (o.l !== undefined) {
      if (!Array.isArray(o.l) || o.l.length > CONFIG.maxLinks) return null;
      file.links = [];
      for (var j = 0; j < o.l.length; j++) {
        var item = o.l[j];
        if (!Array.isArray(item) || typeof item[0] !== "string" || item[0].length > CONFIG.maxUrlLength ||
            typeof item[1] !== "string" || item[1].length > CONFIG.maxLabel) return null;
        file.links.push({ url: item[0], label: item[1] });
      }
    }
    return file;
  }

  /** Runs bytes through a (De)CompressionStream, refusing output beyond `limit` bytes. */
  function runStream(bytes, stream, limit) {
    var reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
    var chunks = [];
    var total = 0;
    function pump() {
      return reader.read().then(function (r) {
        if (r.done) {
          var out = new Uint8Array(total);
          var pos = 0;
          chunks.forEach(function (c) { out.set(c, pos); pos += c.length; });
          return out;
        }
        total += r.value.length;
        if (total > limit) {
          reader.cancel().catch(function () {});
          throw fail("invalid");
        }
        chunks.push(r.value);
        return pump();
      });
    }
    return pump();
  }

  function importKey(c, keyBytes, usage) {
    return c.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, [usage]);
  }

  /** Encrypts a validated file object. Resolves { token, key } (both URL-safe strings). */
  function encryptFile(file) {
    return Promise.resolve().then(function () {
      var c = getSubtle();
      var plain = new TextEncoder().encode(JSON.stringify(packFile(file)));
      if (plain.length > CONFIG.maxPlain) throw fail("toolarge");
      var compress = typeof CompressionStream === "function";
      var version = compress ? V_COMPRESSED : V_PLAIN;
      return (compress ? runStream(plain, new CompressionStream("deflate-raw"), CONFIG.maxPlain * 2) : Promise.resolve(plain)).then(function (payload) {
        var keyBytes = c.getRandomValues(new Uint8Array(KEY_BYTES));
        var nonce = c.getRandomValues(new Uint8Array(NONCE_BYTES));
        return importKey(c, keyBytes, "encrypt").then(function (key) {
          return c.subtle.encrypt({ name: "AES-GCM", iv: nonce, additionalData: new Uint8Array([version]), tagLength: 128 }, key, payload);
        }).then(function (ct) {
          var token = new Uint8Array(1 + NONCE_BYTES + ct.byteLength);
          token[0] = version;
          token.set(nonce, 1);
          token.set(new Uint8Array(ct), 1 + NONCE_BYTES);
          return { token: bytesToB64url(token), key: bytesToB64url(keyBytes) };
        });
      });
    });
  }

  /**
   * Authenticates, decrypts, decompresses and validates a token.
   * Rejects with an Error whose .kind is "unsupported" or "invalid"; nothing
   * is returned unless the GCM tag verified and every field validated.
   */
  function decryptFile(tokenStr, keyStr) {
    return Promise.resolve().then(function () {
      var c = getSubtle();
      if (typeof tokenStr !== "string" || tokenStr.length > CONFIG.maxToken) throw fail("invalid");
      var token = b64urlToBytes(tokenStr);
      var keyBytes = b64urlToBytes(keyStr);
      if (!token || !keyBytes || keyBytes.length !== KEY_BYTES || token.length < 1 + NONCE_BYTES + 16) throw fail("invalid");
      var version = token[0];
      if (version !== V_COMPRESSED && version !== V_PLAIN) throw fail("invalid");
      if (version === V_COMPRESSED && typeof DecompressionStream !== "function") throw fail("unsupported");
      return importKey(c, keyBytes, "decrypt").then(function (key) {
        return c.subtle.decrypt({ name: "AES-GCM", iv: token.slice(1, 1 + NONCE_BYTES), additionalData: new Uint8Array([version]), tagLength: 128 }, key, token.slice(1 + NONCE_BYTES));
      }).catch(function () { throw fail("invalid"); }) // wrong key or modified data
        .then(function (buf) {
          var payload = new Uint8Array(buf);
          return version === V_COMPRESSED ? runStream(payload, new DecompressionStream("deflate-raw"), CONFIG.maxPlain) : payload;
        }).then(function (plain) {
          if (plain.length > CONFIG.maxPlain) throw fail("invalid");
          var data;
          try { data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plain)); } catch (e) { throw fail("invalid"); }
          var file = unpackFile(data);
          if (!file) throw fail("invalid");
          return file;
        }).catch(function (e) { throw e && e.kind ? e : fail("invalid"); });
    });
  }

  /** Builds the shareable address: base + "?d=" + token + "#k=" + key. */
  function buildEncryptedUrl(baseUrl, enc) {
    return baseUrl + "?d=" + enc.token + "#k=" + enc.key;
  }

  /** Extracts the key from a location hash such as "#k=KEY". */
  function keyFromHash(hash) {
    var m = /^#k=([A-Za-z0-9_-]+)$/.exec(hash || "");
    return m ? m[1] : null;
  }

  // ---- Short ID records (static maps) ----

  /** Random opaque identifier (96 bits), e.g. for a new entry in map-N.json. */
  function newRecordId() {
    return bytesToB64url(getSubtle().getRandomValues(new Uint8Array(12)));
  }

  /** A map-N.json record for a validated file, with only the fields that are set. */
  function toMapRecord(file) {
    var r = {};
    ["name", "size", "desc", "mg", "gd", "tg"].forEach(function (k) { if (file[k]) r[k] = file[k]; });
    if (file.links && file.links.length) r.links = file.links.map(function (l) { return l.label ? { label: l.label, url: l.url } : { url: l.url }; });
    return r;
  }

  /**
   * Interprets a viewer address. Returns one of:
   *   { kind: "none" }
   *   { kind: "invalid", reason }
   *   { kind: "encrypted", token, key }
   *   { kind: "map", map, id }
   *   { kind: "inline", file }   (legacy plain or Base64 parameters)
   * Only the first occurrence of a repeated parameter is used.
   */
  function resolveRequest(params, hash) {
    if (params.has("d")) {
      var key = keyFromHash(hash);
      if (!key) return { kind: "invalid", reason: "key" };
      var token = params.get("d");
      if (!/^[A-Za-z0-9_-]{1,12000}$/.test(token)) return { kind: "invalid", reason: "token" };
      return { kind: "encrypted", token: token, key: key };
    }
    var hasInline = CONFIG.queryKeys.some(function (k) { return params.has(k); }) ||
      Array.from(params.keys()).some(function (k) { return /^u\d+$/.test(k); });
    if (hasInline) {
      var plain = params.get("v") === CONFIG.legacyPlainVersion;
      var file = {};
      var bad = false;
      CONFIG.queryKeys.forEach(function (k) {
        if (!params.has(k)) return;
        var raw = params.get(k);
        var value = plain ? raw : b64decode(raw);
        if (value === null) bad = true;
        else file[k] = value;
      });
      if (bad) return { kind: "invalid", reason: "encoding" };
      if (plain) {
        var links = [];
        for (var i = 1; i <= CONFIG.maxLinks; i++) {
          if (params.has("u" + i)) links.push({ url: params.get("u" + i), label: params.get("n" + i) || "" });
        }
        if (links.length) file.links = links;
      }
      return { kind: "inline", file: file };
    }
    var id = params.get("id");
    if (!id) return { kind: "none" };
    var mapKey = Array.from(params.keys()).filter(function (k) { return /^\d+$/.test(k); })[0];
    var map = mapKey || "1";
    if (!/^\d{1,3}$/.test(map)) return { kind: "invalid", reason: "map" };
    return { kind: "map", map: map, id: id };
  }

  // ---- Maps ----

  function isValidMap(data) {
    return data !== null && typeof data === "object" && !Array.isArray(data);
  }

  /** Looks up an own property only, so ids like "constructor" never match. */
  function lookupFile(map, id) {
    if (!Object.prototype.hasOwnProperty.call(map, id)) return null;
    var f = map[id];
    return f !== null && typeof f === "object" && !Array.isArray(f) ? f : null;
  }

  return {
    CONFIG: CONFIG,
    PROVIDERS: PROVIDERS,
    b64decode: b64decode,
    parseMega: parseMega,
    parseDrive: parseDrive,
    parseTelegram: parseTelegram,
    guessProvider: guessProvider,
    checkCustomUrl: checkCustomUrl,
    classifySource: classifySource,
    buildLinks: buildLinks,
    cleanText: cleanText,
    normalizeSize: normalizeSize,
    encryptFile: encryptFile,
    decryptFile: decryptFile,
    buildEncryptedUrl: buildEncryptedUrl,
    keyFromHash: keyFromHash,
    newRecordId: newRecordId,
    toMapRecord: toMapRecord,
    looksLikeUrl: looksLikeUrl,
    resolveRequest: resolveRequest,
    isValidMap: isValidMap,
    lookupFile: lookupFile,
  };
});
