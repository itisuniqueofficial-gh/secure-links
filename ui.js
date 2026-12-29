// Small DOM helpers shared by the viewer and the generator.
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var spriteUrl = document.documentElement.dataset.icons || "icons.svg";

  function el(tag, text, className) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /** Font Awesome icon from the local sprite (icons.svg). Decorative: hidden from screen readers. */
  function icon(name) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    var use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", spriteUrl + "#" + name);
    svg.appendChild(use);
    return svg;
  }

  /** Copies text. Resolves true on success, false when the browser refuses. */
  function copyText(text) {
    function legacy() {
      var ta = el("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.className = "sr-only";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove();
      return ok;
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacy(); });
    }
    return Promise.resolve(legacy());
  }

  /** Writes a short status message into a live region and clears it after a delay. */
  function flash(region, text, ms) {
    region.textContent = text;
    clearTimeout(region._t);
    if (text) region._t = setTimeout(function () { region.textContent = ""; }, ms || 3000);
  }

  /** Download buttons for the links returned by SecureLinks.buildLinks(). Every button opens its own configured destination. */
  function providerButtons(links) {
    var list = el("div", null, "providers");
    links.forEach(function (l) {
      var a = el("a", null, "btn btn-provider");
      a.href = l.href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.setAttribute("aria-label", "Download from " + l.label + " (opens in a new tab)");
      a.appendChild(icon(l.icon));
      a.appendChild(el("span", l.label));
      a.appendChild(icon("arrow-up-right-from-square"));
      list.appendChild(a);
    });
    return list;
  }

  window.SLUI = { el: el, icon: icon, copyText: copyText, flash: flash, providerButtons: providerButtons };
})();
