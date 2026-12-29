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
  };

  // ---- Base64 (UTF-8 safe, standard and URL-safe alphabets) ----

  function b64encode(str) {
    var bytes = new TextEncoder().encode(String(str));
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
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
      label: "Mega",
      parse: parseMega,
      url: function (v) {
        var p = v.split("#");
        return "https://mega.nz/file/" + p[0] + "#" + p[1];
      },
    },
    gd: {
      label: "Google Drive",
      parse: parseDrive,
      url: function (v) {
        return "https://drive.google.com/uc?export=download&id=" + encodeURIComponent(v);
      },
    },
    tg: {
      label: "Telegram",
      parse: parseTelegram,
      url: function (v) {
        return "https://t.me/" + CONFIG.telegramBot + "?start=" + encodeURIComponent(v);
      },
    },
  };

  /**
   * Validates the provider fields of a file record.
   * Returns { links: [{key,label,href}], invalid: [label] }; nothing is
   * fabricated: invalid values are reported, never turned into links.
   */
  function buildLinks(file) {
    var links = [];
    var invalid = [];
    Object.keys(PROVIDERS).forEach(function (key) {
      var raw = file[key];
      if (raw == null || raw === "") return;
      var p = PROVIDERS[key];
      var value = typeof raw === "string" ? p.parse(raw) : null;
      if (value) links.push({ key: key, label: p.label, href: p.url(value) });
      else invalid.push(p.label);
    });
    return { links: links, invalid: invalid };
  }

  /**
   * Checks a parsed map file. Returns the map object or null.
   * Entries are looked up with lookupFile(), never by plain indexing.
   */
  function isValidMap(data) {
    return data !== null && typeof data === "object" && !Array.isArray(data);
  }

  function lookupFile(map, id) {
    if (!Object.prototype.hasOwnProperty.call(map, id)) return null;
    var f = map[id];
    return f !== null && typeof f === "object" && !Array.isArray(f) ? f : null;
  }

  return {
    CONFIG: CONFIG,
    PROVIDERS: PROVIDERS,
    b64encode: b64encode,
    b64decode: b64decode,
    parseMega: parseMega,
    parseDrive: parseDrive,
    parseTelegram: parseTelegram,
    buildLinks: buildLinks,
    isValidMap: isValidMap,
    lookupFile: lookupFile,
  };
});
