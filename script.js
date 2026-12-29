(function () {
  "use strict";

  var SL = window.SecureLinks;
  var el = SLUI.el;
  var icon = SLUI.icon;
  var out = document.getElementById("output");
  var title = document.getElementById("page-title");
  var FETCH_TIMEOUT_MS = 10000;

  function setBusy(busy) {
    out.setAttribute("aria-busy", busy ? "true" : "false");
  }

  /** Notice card: kind is "info", "error" or "warning". */
  function notice(kind, text, extra) {
    var box = el("div", null, "notice notice-" + kind);
    if (kind === "error") box.setAttribute("role", "alert");
    box.appendChild(icon(kind === "info" ? "circle-info" : kind === "error" ? "circle-exclamation" : "triangle-exclamation"));
    box.appendChild(el("p", text));
    if (extra) box.appendChild(extra);
    return box;
  }

  function show(node) {
    out.textContent = "";
    out.appendChild(node);
    setBusy(false);
  }

  function showLoading() {
    var box = el("div", null, "notice notice-info");
    var spinner = icon("spinner");
    spinner.classList.add("icon-spin");
    box.appendChild(spinner);
    box.appendChild(el("p", "Loading file information"));
    out.textContent = "";
    out.appendChild(box);
    setBusy(true);
  }

  function showEmpty() {
    var link = el("a", "Open the link generator", "inline-link");
    link.href = document.documentElement.dataset.tool;
    var box = notice("info", "No file selected. Open a complete Secure Links address to see file details.");
    box.appendChild(link);
    show(box);
  }

  function iconButton(label, iconName, className) {
    var b = el("button", null, "btn " + (className || ""));
    b.type = "button";
    b.appendChild(icon(iconName));
    b.appendChild(el("span", label));
    return b;
  }

  function detail(dl, label, value) {
    var text = SL.cleanText(value);
    if (!text) return; // hide empty sections
    var wrap = el("div", null, "detail");
    wrap.appendChild(el("dt", label));
    wrap.appendChild(el("dd", text));
    dl.appendChild(wrap);
  }

  function actions() {
    var wrap = el("div", null, "actions");
    var status = el("p", null, "small");
    status.setAttribute("role", "status");

    var copy = iconButton("Copy link", "copy");
    copy.addEventListener("click", function () {
      SLUI.copyText(window.location.href).then(function (ok) {
        SLUI.flash(status, ok ? "Link copied to clipboard." : "Copy failed. Copy the address from the browser address bar instead.");
      });
    });
    wrap.appendChild(copy);

    if (typeof navigator.share === "function") {
      var share = iconButton("Share", "share-nodes");
      share.addEventListener("click", function () {
        navigator.share({ title: document.title, url: window.location.href }).catch(function (err) {
          if (err && err.name !== "AbortError") SLUI.flash(status, "Sharing failed. Use Copy link instead.");
        });
      });
      wrap.appendChild(share);
    }
    return [wrap, status];
  }

  function renderFile(file) {
    var built = SL.buildLinks(file);
    var name = SL.cleanText(file.name) || "Untitled file";
    var card = el("article", null, "card");

    title.textContent = name;
    document.title = name + " | Secure Links";

    var dl = el("dl", null, "details");
    detail(dl, "Size", file.size);
    detail(dl, "Description", file.desc);
    if (dl.children.length) card.appendChild(dl);

    var heading = el("h2", "Download", "section-title");
    card.appendChild(heading);
    if (built.links.length) {
      card.appendChild(SLUI.providerButtons(built.links));
    } else {
      card.appendChild(notice("error", "No download link is available for this file."));
    }
    if (built.invalid.length) {
      card.appendChild(notice("warning", built.invalid.join(", ") + (built.invalid.length > 1 ? " links are" : " link is") + " unavailable because the stored address is not valid."));
    }

    actions().forEach(function (n) { card.appendChild(n); });
    show(card);
  }

  function renderProblem(text, retry) {
    var extra = null;
    if (retry) {
      extra = iconButton("Try again", "arrow-rotate-right");
      extra.addEventListener("click", retry);
    }
    title.textContent = "File information";
    show(notice("error", text, extra));
  }

  function loadMap(request) {
    var mapFile = "map-" + request.map + ".json";
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller && setTimeout(function () { controller.abort(); }, FETCH_TIMEOUT_MS);
    var problem = function (kind) { var e = new Error(kind); e.kind = kind; return e; };

    // Default HTTP caching: _headers sets max-age=300 with revalidation, so repeat
    // visits are cheap and metadata edits show up within about five minutes.
    fetch(mapFile, controller ? { signal: controller.signal } : undefined)
      .then(function (res) {
        if (res.status === 404) throw problem("missing");
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.text();
      })
      .then(function (text) {
        var data = {}; // an empty map file means "no files yet"
        if (text.trim()) {
          try { data = JSON.parse(text); } catch (e) { throw problem("invalid"); }
        }
        if (!SL.isValidMap(data)) throw problem("invalid");
        var file = SL.lookupFile(data, request.id);
        if (file) renderFile(file);
        else renderProblem(Object.keys(data).length
          ? "File not found. Check the file ID in the link."
          : "File map " + request.map + " contains no files.");
      })
      .catch(function (err) {
        if (err.kind === "missing") renderProblem("File map " + request.map + " does not exist.");
        else if (err.kind === "invalid") renderProblem("File map " + request.map + " is not valid and cannot be read.");
        else renderProblem("Could not load file information. Check your connection and try again.", function () { start(); });
      })
      .then(function () { if (timer) clearTimeout(timer); });
  }

  var DAMAGED = "This link is damaged, has been changed, or is incomplete, so it cannot be opened safely. Ask for a new link.";

  function openEncrypted(request) {
    showLoading();
    SL.decryptFile(request.token, request.key).then(renderFile, function (err) {
      renderProblem(err && err.kind === "unsupported"
        ? "This browser cannot open this link. Update your browser or try another one."
        : DAMAGED);
    });
  }

  function start() {
    var request = SL.resolveRequest(new URLSearchParams(window.location.search), window.location.hash);
    if (request.kind === "none") return showEmpty();
    if (request.kind === "invalid") {
      return renderProblem(request.reason === "map" ? "That file map does not exist."
        : request.reason === "key" ? "This link is incomplete. Copy the whole address, including the part after the # sign."
        : DAMAGED);
    }
    if (request.kind === "encrypted") return openEncrypted(request);
    if (request.kind === "inline") return renderFile(request.file);
    showLoading();
    loadMap(request);
  }

  start();
  // Pasting an address that differs only after "#" does not reload the page, so re-read it.
  window.addEventListener("hashchange", start);
})();
