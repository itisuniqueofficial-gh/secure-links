(function () {
  "use strict";

  var SL = window.SecureLinks;
  var el = SLUI.el;
  var form = document.getElementById("generateForm");
  var sources = document.getElementById("sources");
  var sourcesError = document.getElementById("sources-error");
  var addBtn = document.getElementById("addBtn");
  var resetBtn = document.getElementById("resetBtn");
  var output = document.getElementById("output");
  var copyBtn = document.getElementById("copyBtn");
  var openBtn = document.getElementById("openBtn");
  var status = document.getElementById("status");
  var preview = document.getElementById("preview");
  var previewButtons = document.getElementById("previewButtons");
  var template = document.getElementById("sourceTemplate");
  var baseUrl = window.location.origin + (form.dataset.siteRoot || "/");
  var DRAFT_KEY = "secure-links-draft";
  var FIELDS = ["name", "size", "desc"];
  var touched = new WeakSet();
  var rowCounter = 0;
  var frame = 0;
  var resetTimer;
  var lastUrl = null;

  // ---- Validation of the three file fields ----

  function textRule(max, requiredMsg, longMsg) {
    return function (raw) {
      var v = SL.cleanText(raw);
      if (!v) return { error: requiredMsg };
      return v.length > max ? { error: longMsg } : { value: v };
    };
  }

  var RULES = {
    name: textRule(SL.CONFIG.maxName, "Enter the file name.", "Use at most " + SL.CONFIG.maxName + " characters."),
    size: function (raw) {
      var v = SL.normalizeSize(raw);
      return v ? { value: v } : { error: "Enter a size such as 500 MB or 1.2 GB." };
    },
    desc: textRule(SL.CONFIG.maxDesc, "Enter a short description.", "Use at most " + SL.CONFIG.maxDesc + " characters."),
  };

  function field(id) { return document.getElementById(id); }

  function setError(input, box, message) {
    box.textContent = message || "";
    box.hidden = !message;
    if (message) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }

  // ---- Download URL rows ----

  function rows() { return Array.prototype.slice.call(sources.children); }

  function addRow(url, label, manual) {
    var row = template.content.firstElementChild.cloneNode(true);
    var n = ++rowCounter;
    var urlInput = row.querySelector(".source-url");
    var labelInput = row.querySelector(".source-label");
    var error = row.querySelector(".source-error");
    var labels = row.querySelectorAll("label");
    urlInput.id = "source-url-" + n;
    labelInput.id = "source-label-" + n;
    error.id = "source-error-" + n;
    urlInput.setAttribute("aria-describedby", error.id);
    labels[0].htmlFor = urlInput.id;
    labels[1].htmlFor = labelInput.id;
    urlInput.value = url || "";
    labelInput.value = label || "";
    row.dataset.manual = manual ? "1" : "";
    sources.appendChild(row);
    renumber();
    return row;
  }

  function renumber() {
    var all = rows();
    all.forEach(function (row, i) {
      row.querySelector("label").firstChild.textContent = "Download URL " + (i + 1);
      row.querySelector(".source-remove").setAttribute("aria-label", "Remove download URL " + (i + 1));
    });
    addBtn.disabled = all.length >= SL.CONFIG.maxLinks;
  }

  function onUrlInput(row) {
    if (row.dataset.manual) return;
    var c = SL.classifySource(row.querySelector(".source-url").value);
    row.querySelector(".source-label").value = c.label || "";
  }

  // ---- Evaluation and rendering ----

  function evaluate() {
    var result = { file: {}, errors: {}, rowErrors: [], valid: 0 };
    FIELDS.forEach(function (id) {
      var r = RULES[id](field(id).value);
      if (r.error) result.errors[id] = r.error;
      else result.file[id] = r.value;
    });

    var links = [];
    var slotTaken = {};
    rows().forEach(function (row, i) {
      var raw = row.querySelector(".source-url").value;
      if (!raw.trim()) { result.rowErrors[i] = ""; return; }
      var c = SL.classifySource(raw);
      if (c.error) { result.rowErrors[i] = c.error; return; }
      result.rowErrors[i] = "";
      result.valid++;
      var typed = SL.cleanText(row.querySelector(".source-label").value).slice(0, SL.CONFIG.maxLabel);
      var renamed = row.dataset.manual && typed && typed !== c.label;
      if (c.type !== "custom" && !renamed && !slotTaken[c.type]) {
        slotTaken[c.type] = true;
        result.file[c.type] = c.value;
      } else {
        links.push({ url: c.type === "custom" ? c.url : c.href, label: typed && typed !== c.label ? typed : "" });
      }
    });
    if (links.length) result.file.links = links;
    return result;
  }

  function showPreview(file) {
    var built = SL.buildLinks(file);
    previewButtons.textContent = "";
    previewButtons.appendChild(SLUI.providerButtons(built.links));
    preview.hidden = !built.links.length;
  }

  function render() {
    frame = 0;
    var r = evaluate();
    var shown = rows();

    FIELDS.forEach(function (id) {
      setError(field(id), document.getElementById(id + "-error"), touched.has(field(id)) ? r.errors[id] : "");
    });
    shown.forEach(function (row, i) {
      var input = row.querySelector(".source-url");
      setError(input, row.querySelector(".source-error"), touched.has(input) ? r.rowErrors[i] : "");
    });

    var rowProblem = r.rowErrors.some(Boolean);
    var needSource = r.valid === 0 && !rowProblem;
    var sourceTouched = shown.some(function (row) { return touched.has(row.querySelector(".source-url")); });
    sourcesError.textContent = needSource && sourceTouched ? "Add at least one download URL." : "";
    sourcesError.hidden = !sourcesError.textContent;

    var url = null;
    if (!Object.keys(r.errors).length && !rowProblem && r.valid > 0) {
      url = SL.buildFileUrl(baseUrl, r.file);
      if (url.length > SL.CONFIG.maxGeneratedLength) {
        sourcesError.textContent = "The link is too long. Remove some download URLs or shorten the text.";
        sourcesError.hidden = false;
        url = null;
      }
    }

    if (url === lastUrl && url !== null) return; // nothing changed: skip DOM work
    lastUrl = url;

    if (url) {
      output.value = url;
      openBtn.href = url;
      openBtn.removeAttribute("aria-disabled");
      copyBtn.disabled = false;
      status.textContent = "Link ready. Copy it, or open it to check the result.";
      showPreview(r.file);
    } else {
      output.value = "";
      openBtn.removeAttribute("href");
      openBtn.setAttribute("aria-disabled", "true");
      copyBtn.disabled = true;
      preview.hidden = true;
      status.textContent = anyFilled()
        ? "Complete the highlighted fields to create the link."
        : "Fill in the file details to see the link here.";
    }
  }

  function schedule() {
    if (!frame) frame = setTimeout(render, 30); // coalesces bursts of input events
  }

  function anyFilled() {
    return FIELDS.some(function (id) { return field(id).value.trim(); }) ||
      rows().some(function (row) { return row.querySelector(".source-url").value.trim(); });
  }

  // ---- Draft (kept for the browser session so a refresh does not lose input) ----

  function saveDraft() {
    try {
      if (!anyFilled()) return sessionStorage.removeItem(DRAFT_KEY);
      var draft = { rows: rows().map(function (row) {
        return { url: row.querySelector(".source-url").value, label: row.querySelector(".source-label").value, manual: !!row.dataset.manual };
      }) };
      FIELDS.forEach(function (id) { draft[id] = field(id).value; });
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch (e) { /* storage unavailable: the draft is simply not kept */ }
  }

  function restoreDraft() {
    try {
      var draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
      if (!draft || typeof draft !== "object") return;
      FIELDS.forEach(function (id) { if (typeof draft[id] === "string") field(id).value = draft[id]; });
      (Array.isArray(draft.rows) ? draft.rows : []).slice(0, SL.CONFIG.maxLinks).forEach(function (r) {
        if (r && typeof r.url === "string") addRow(r.url, String(r.label || ""), r.manual);
      });
    } catch (e) { /* ignore a corrupt draft */ }
  }

  // ---- Events (all delegated on the form: one listener per type) ----

  form.addEventListener("input", function (e) {
    var row = e.target.closest(".source");
    if (row) {
      if (e.target.classList.contains("source-label")) row.dataset.manual = e.target.value.trim() ? "1" : "";
      else onUrlInput(row);
    }
    saveDraft();
    schedule();
  });

  form.addEventListener("focusout", function (e) {
    var t = e.target;
    if (t.tagName !== "INPUT" || t.classList.contains("source-label")) return;
    if (t.id === "size") {
      var n = SL.normalizeSize(t.value);
      if (n) t.value = n;
    }
    // An optional empty URL row does not complain.
    if (t.classList.contains("source-url") && !t.value.trim() && rows().length > 1) return;
    touched.add(t);
    schedule();
  });

  form.addEventListener("click", function (e) {
    var remove = e.target.closest(".source-remove");
    if (remove) {
      var row = remove.closest(".source");
      if (rows().length === 1) {
        row.querySelector(".source-url").value = "";
        row.querySelector(".source-label").value = "";
        row.dataset.manual = "";
        row.querySelector(".source-url").focus();
      } else {
        var all = rows();
        var next = all[all.indexOf(row) + 1] || all[all.indexOf(row) - 1];
        row.remove();
        renumber();
        next.querySelector(".source-url").focus();
      }
      lastUrl = undefined;
      saveDraft();
      schedule();
    } else if (e.target.closest("#addBtn")) {
      addRow().querySelector(".source-url").focus();
      saveDraft();
    }
  });

  form.addEventListener("submit", function (e) { e.preventDefault(); });

  copyBtn.addEventListener("click", function () {
    SLUI.copyText(output.value).then(function (ok) {
      if (ok) SLUI.flash(status, "Link copied to clipboard.", 3000);
      else {
        output.focus();
        output.select();
        SLUI.flash(status, "Copy failed. The link is selected: press Ctrl+C or Cmd+C.", 6000);
      }
    });
  });

  openBtn.addEventListener("click", function (e) {
    if (openBtn.getAttribute("aria-disabled") === "true") e.preventDefault();
  });

  // Reset asks for a second click when there is something to lose.
  var resetLabel = resetBtn.querySelector("span");
  function disarmReset() {
    clearTimeout(resetTimer);
    resetBtn.dataset.armed = "";
    resetLabel.textContent = "Reset";
  }
  resetBtn.addEventListener("click", function () {
    if (anyFilled() && !resetBtn.dataset.armed) {
      resetBtn.dataset.armed = "1";
      resetLabel.textContent = "Click again to clear everything";
      resetTimer = setTimeout(disarmReset, 4000);
      return;
    }
    disarmReset();
    form.reset();
    sources.textContent = "";
    touched = new WeakSet();
    addRow();
    lastUrl = undefined;
    saveDraft();
    render();
    field("name").focus();
  });

  restoreDraft();
  if (!rows().length) addRow();
  render();
})();
