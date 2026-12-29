// Loads Giscus only when the comments section approaches the viewport, so a
// slow or blocked third party can never delay or break the main content.
(function () {
  "use strict";
  var host = document.getElementById("comments-thread");
  if (!host) return;

  function load() {
    var s = document.createElement("script");
    s.src = "https://giscus.app/client.js";
    s.async = true;
    s.crossOrigin = "anonymous";
    var d = host.dataset;
    s.setAttribute("data-repo", d.repo);
    s.setAttribute("data-repo-id", d.repoId);
    s.setAttribute("data-category", d.category);
    s.setAttribute("data-category-id", d.categoryId);
    s.setAttribute("data-mapping", "pathname");
    s.setAttribute("data-strict", "0");
    s.setAttribute("data-reactions-enabled", "1");
    s.setAttribute("data-emit-metadata", "0");
    s.setAttribute("data-input-position", "bottom");
    s.setAttribute("data-theme", "light");
    s.setAttribute("data-lang", "en");
    s.onerror = function () {
      var p = document.createElement("p");
      p.className = "small";
      p.textContent = "Comments could not be loaded.";
      host.appendChild(p);
    };
    host.appendChild(s);
  }

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        io.disconnect();
        load();
      }
    }, { rootMargin: "300px" });
    io.observe(host);
  } else {
    load();
  }
})();
