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
    // Current generator output uses plain parameters plus "v=2". Older links
    // carry Base64 values without "v" and are still decoded.
    urlVersion: "2",
    maxName: 200,
    maxDesc: 500,
    maxLabel: 40,
    maxLinks: 25, // custom download URLs per file
    maxUrlLength: 2048,
    maxGeneratedLength: 8000, // keeps shareable links within what chat apps and servers accept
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
    [/(^|\.)mega\.(nz|io)$/, "Mega", "cloud-arrow-down"],
    [/^(drive|docs)\.google\.com$/, "Google Drive", "google-drive"],
    [/^(t|telegram)\.me$/, "Telegram", "telegram"],
    [/(^|\.)dropbox\.com$/, "Dropbox", "download"],
    [/^(onedrive\.live\.com|1drv\.ms)$/, "OneDrive", "download"],
    [/(^|\.)mediafire\.com$/, "MediaFire", "download"],
    [/(^|\.)pixeldrain\.com$/, "Pixeldrain", "download"],
    [/(^|\.)gofile\.io$/, "Gofile", "download"],
    [/^(www\.)?github\.com$/, "GitHub", "download"],
  ];

  /** Provider name and icon for a hostname; unknown hosts use the hostname itself. */
  function guessProvider(hostname) {
    var h = String(hostname || "").toLowerCase();
    for (var i = 0; i < KNOWN_HOSTS.length; i++) {
      if (KNOWN_HOSTS[i][0].test(h)) return { label: KNOWN_HOSTS[i][1], icon: KNOWN_HOSTS[i][2] };
    }
    return { label: h.replace(/^www\./, "").slice(0, CONFIG.maxLabel), icon: "download" };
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
    var known = { "Mega": ["mg", parseMega], "Google Drive": ["gd", parseDrive], "Telegram": ["tg", parseTelegram] }[check.provider.label];
    var value = known && known[1](v);
    if (value) {
      p = PROVIDERS[known[0]];
      return { type: known[0], value: value, label: p.label, icon: p.icon, href: p.url(value) };
    }
    return { type: "custom", url: check.url, label: check.provider.label, icon: check.provider.icon, href: check.url };
  }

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
      if (value) links.push({ key: key, label: p.label, icon: p.icon, href: p.url(value) });
      else invalid.push(p.label);
    });
    var custom = Array.isArray(file.links) ? file.links.slice(0, CONFIG.maxLinks) : [];
    custom.forEach(function (item) {
      var c = item && typeof item === "object" ? checkCustomUrl(item.url) : { error: "invalid" };
      var label = cleanText(item && item.label).slice(0, CONFIG.maxLabel);
      if (c.error) invalid.push(label || "Custom");
      else links.push({ key: "custom", label: label || c.provider.label, icon: c.provider.icon, href: c.url });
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

  // ---- Link URLs ----

  /** Builds a shareable viewer URL from validated canonical field values. */
  function buildFileUrl(baseUrl, file) {
    var params = new URLSearchParams();
    params.set("v", CONFIG.urlVersion);
    CONFIG.queryKeys.forEach(function (key) {
      if (file[key]) params.set(key, file[key]);
    });
    (file.links || []).forEach(function (item, i) {
      params.set("u" + (i + 1), item.url);
      if (item.label) params.set("n" + (i + 1), item.label);
    });
    return baseUrl + "?" + params.toString();
  }

  /**
   * Interprets a viewer query string. Returns one of:
   *   { kind: "none" }
   *   { kind: "invalid", reason }
   *   { kind: "map", map, id }
   *   { kind: "inline", file }   (file fields are plain strings)
   * Only the first occurrence of a repeated parameter is used.
   */
  function resolveRequest(params) {
    var hasInline = CONFIG.queryKeys.some(function (k) { return params.has(k); }) ||
      Array.from(params.keys()).some(function (k) { return /^u\d+$/.test(k); });
    if (hasInline) {
      var plain = params.get("v") === CONFIG.urlVersion;
      var file = {};
      var bad = false;
      CONFIG.queryKeys.forEach(function (key) {
        if (!params.has(key)) return;
        var raw = params.get(key);
        var value = plain ? raw : b64decode(raw);
        if (value === null) bad = true;
        else file[key] = value;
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
    b64encode: b64encode,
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
    buildFileUrl: buildFileUrl,
    resolveRequest: resolveRequest,
    isValidMap: isValidMap,
    lookupFile: lookupFile,
  };
});
