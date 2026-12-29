(function () {
  "use strict";

  var SL = window.SecureLinks;
  var form = document.getElementById("generateForm");
  var outputSection = document.getElementById("outputSection");
  var output = document.getElementById("output");
  var copyBtn = document.getElementById("copyBtn");
  var copyStatus = document.getElementById("copyStatus");
  var openBtn = document.getElementById("openBtn");
  var clearBtn = document.getElementById("clearBtn");
  var formError = document.getElementById("form-error");
  var siteRoot = (form.dataset.siteRoot || "/").replace(/\/$/, "");
  var copyTimer;

  var FIELDS = {
    name: { required: "Enter a file name." },
    size: { required: "Enter a file size." },
    desc: { required: "Enter a description." },
    mg: { parse: SL.parseMega, invalid: "Enter a valid Mega file link, including the decryption key (ID#KEY)." },
    gd: { parse: SL.parseDrive, invalid: "Enter a valid Google Drive file link or file ID. Folder links are not supported." },
    tg: { parse: SL.parseTelegram, invalid: "Enter a valid Telegram start value (letters, digits, - and _, up to 64) or a link to the supported bot." },
  };

  function input(id) { return document.getElementById(id); }

  function showError(id, message) {
    var field = input(id);
    var msg = document.getElementById(id + "-error");
    msg.textContent = message || "";
    msg.hidden = !message;
    if (message) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  }

  function resetErrors() {
    Object.keys(FIELDS).forEach(function (id) { showError(id, ""); });
    formError.hidden = true;
    formError.textContent = "";
  }

  function hideOutput() {
    output.value = "";
    openBtn.removeAttribute("href");
    outputSection.hidden = true;
    copyStatus.textContent = "";
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    resetErrors();
    hideOutput();

    var values = {};
    var firstInvalid = null;
    var providerCount = 0;

    Object.keys(FIELDS).forEach(function (id) {
      var def = FIELDS[id];
      var raw = input(id).value.trim();
      var error = "";
      if (!raw) {
        if (def.required) error = def.required;
      } else if (def.parse) {
        var parsed = def.parse(raw);
        if (parsed) { values[id] = parsed; providerCount++; }
        else error = def.invalid;
      } else {
        values[id] = raw;
      }
      if (error) {
        showError(id, error);
        firstInvalid = firstInvalid || input(id);
      }
    });

    if (!firstInvalid && providerCount === 0) {
      formError.textContent = "Add at least one download source: Mega, Google Drive, or Telegram.";
      formError.hidden = false;
      firstInvalid = input("mg");
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    var params = new URLSearchParams();
    SL.CONFIG.queryKeys.forEach(function (key) {
      if (values[key]) params.set(key, SL.b64encode(values[key]));
    });
    var url = window.location.origin + siteRoot + "/?" + params.toString();

    output.value = url;
    openBtn.href = url;
    openBtn.setAttribute("aria-label", "Open generated link in a new tab");
    outputSection.hidden = false;
    output.focus();
    output.select();
  });

  function setCopyStatus(text) {
    copyStatus.textContent = text;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(function () { copyStatus.textContent = ""; }, 2500);
  }

  copyBtn.addEventListener("click", function () {
    var value = output.value;
    if (!value) return;
    function fallback() {
      output.focus();
      output.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      setCopyStatus(ok ? "Copied to clipboard." : "Copy failed. The link is selected; press Ctrl+C or Cmd+C.");
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(value).then(function () { setCopyStatus("Copied to clipboard."); }, fallback);
    } else {
      fallback();
    }
  });

  clearBtn.addEventListener("click", function () {
    form.reset();
    resetErrors();
    hideOutput();
    input("name").focus();
  });
})();
