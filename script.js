(function () {
  "use strict";

  var SL = window.SecureLinks;
  var out = document.getElementById("output");
  var FETCH_TIMEOUT_MS = 10000;

  function el(tag, text, className) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function setBusy(busy) {
    out.setAttribute("aria-busy", busy ? "true" : "false");
  }

  function renderMessage(text, kind, retry) {
    out.textContent = "";
    var p = el("p", text, "message " + kind);
    if (kind === "error") p.setAttribute("role", "alert");
    out.appendChild(p);
    if (retry) {
      var btn = el("button", "Try again", "btn");
      btn.type = "button";
      btn.addEventListener("click", retry);
      out.appendChild(btn);
    }
    setBusy(false);
  }

  function field(label, value) {
    var p = el("p");
    p.appendChild(el("strong", label + ": "));
    p.appendChild(document.createTextNode(typeof value === "string" && value.trim() ? value : "N/A"));
    return p;
  }

  function renderFile(file) {
    var built = SL.buildLinks(file);
    out.textContent = "";

    var info = el("div", null, "file-info");
    info.appendChild(field("Name", file.name));
    info.appendChild(field("Size", file.size));
    info.appendChild(field("Description", file.desc));
    out.appendChild(info);

    if (built.links.length) {
      var links = el("div", null, "links");
      built.links.forEach(function (l) {
        var a = el("a", "Download via " + l.label, l.key);
        a.href = l.href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.setAttribute("aria-label", "Download via " + l.label + " (opens in a new tab)");
        links.appendChild(a);
      });
      out.appendChild(links);
    } else {
      out.appendChild(el("p", "No valid download links are available for this file.", "message error"));
    }
    if (built.invalid.length) {
      out.appendChild(
        el("p", "Skipped invalid link(s): " + built.invalid.join(", ") + ".", "message warning")
      );
    }

    if (typeof file.name === "string" && file.name.trim()) {
      document.title = file.name.trim() + " | Secure Links";
    }
    setBusy(false);
  }

  function setNoindex() {
    var robots = document.querySelector('meta[name="robots"]');
    if (robots) robots.setAttribute("content", "noindex,follow");
  }

  function fromQueryOverride(params) {
    var file = {};
    var bad = [];
    SL.CONFIG.queryKeys.forEach(function (key) {
      if (!params.has(key)) return;
      var decoded = SL.b64decode(params.get(key));
      if (decoded === null) bad.push(key);
      else file[key] = decoded;
    });
    return { file: file, bad: bad };
  }

  function loadFromMap(mapNumber, fileId) {
    var mapFile = "map-" + mapNumber + ".json";
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller && setTimeout(function () { controller.abort(); }, FETCH_TIMEOUT_MS);
    var retry = function () { renderMessage("Loading file information…", "status"); setBusy(true); loadFromMap(mapNumber, fileId); };

    // Default HTTP caching: GitHub Pages sends ETag + max-age=600, so repeat
    // visits are cheap and metadata updates appear within ten minutes.
    fetch(mapFile, controller ? { signal: controller.signal } : undefined)
      .then(function (res) {
        if (res.status === 404) {
          var e = new Error("missing");
          e.kind = "missing";
          throw e;
        }
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.text();
      })
      .then(function (text) {
        var data;
        if (!text.trim()) data = {}; // an empty map file means "no files yet"
        else {
          try { data = JSON.parse(text); } catch (e) { var pe = new Error("invalid"); pe.kind = "invalid"; throw pe; }
        }
        if (!SL.isValidMap(data)) { var ve = new Error("invalid"); ve.kind = "invalid"; throw ve; }
        var file = SL.lookupFile(data, fileId);
        if (!file) {
          renderMessage(
            Object.keys(data).length
              ? "File not found. Check the file ID in the link."
              : "File map " + mapNumber + " contains no files.",
            "error"
          );
          return;
        }
        renderFile(file);
      })
      .catch(function (err) {
        if (err.kind === "missing") renderMessage("File map " + mapNumber + " does not exist.", "error");
        else if (err.kind === "invalid") renderMessage("File map " + mapNumber + " is not valid and cannot be read.", "error");
        else renderMessage("Could not load file information. Check your connection and try again.", "error", retry);
      })
      .then(function () { if (timer) clearTimeout(timer); });
  }

  var params = new URLSearchParams(window.location.search);
  var hasParams = Array.from(params.keys()).length > 0;
  if (hasParams) setNoindex();

  var mapKey = Array.from(params.keys()).filter(function (k) { return /^\d+$/.test(k); })[0];
  var mapNumber = mapKey || "1";
  var hasOverride = SL.CONFIG.queryKeys.some(function (k) { return params.has(k); });

  if (hasOverride) {
    var parsed = fromQueryOverride(params);
    if (parsed.bad.length) renderMessage("This link is damaged: its encoded data could not be read.", "error");
    else renderFile(parsed.file);
  } else if (!params.get("id")) {
    renderMessage("No file ID provided. Open a complete Secure Link to see file details.", "status");
  } else if (!/^\d{1,3}$/.test(mapNumber)) {
    renderMessage("File map " + mapNumber + " does not exist.", "error");
  } else {
    renderMessage("Loading file information…", "status");
    setBusy(true);
    loadFromMap(mapNumber, params.get("id"));
  }
})();
