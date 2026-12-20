// Standalone labs share Material's site-scoped palette, including under a Pages subpath.
(() => {
  const system = matchMedia("(prefers-color-scheme: dark)");
  const key = new URL("../", location.href).pathname + ".__palette";
  function apply() {
    let scheme;
    try {
      scheme = JSON.parse(localStorage.getItem(key))?.color?.scheme;
    } catch {
      // Storage may be unavailable when opening an experiment locally.
    }
    const theme = scheme === "slate" ? "dark"
      : scheme === "default" ? "light" : system.matches ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }
  apply();
  system.addEventListener("change", apply);
  window.addEventListener("pageshow", apply);
  window.addEventListener("storage", event => { if (event.key === key) apply(); });
})();
