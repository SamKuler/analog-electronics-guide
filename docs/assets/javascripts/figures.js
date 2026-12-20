// Keep one live SVG so symbol references and site colors survive magnification.
document$.subscribe(() => {
  for (const svg of document.querySelectorAll("article svg.ae-figure")) {
    if (svg.closest("button, a")) continue;
    const opener = document.createElement("button");
    opener.type = "button";
    opener.className = "ae-zoom";
    opener.setAttribute("aria-label", "放大查看 · " + (svg.getAttribute("aria-label") || "电路图"));
    opener.setAttribute("aria-haspopup", "dialog");
    svg.replaceWith(opener);
    opener.append(svg);
    opener.addEventListener("click", () => {
      const dialog = document.createElement("dialog");
      dialog.className = "ae-viewer md-typeset";
      dialog.setAttribute("aria-label", opener.getAttribute("aria-label"));
      dialog.innerHTML = `<div class="ae-view-controls">
        <button type="button">适宽</button>
        <button type="button">放大</button>
        <button type="button" autofocus>关闭</button>
        </div><div class="ae-view-image" tabindex="0" aria-label="放大图，可滚动查看"></div>`;
      document.body.append(dialog);
      const viewport = dialog.querySelector(".ae-view-image");
      const [fit, zoom, close] = dialog.querySelectorAll("button");
      opener.style.height = opener.offsetHeight + "px";
      viewport.append(svg);
      const scale = value => {
        svg.style.width = value;
        zoom.disabled = svg.getBoundingClientRect().width >= 3000;
      };
      fit.onclick = () => scale("100%");
      zoom.onclick = () => scale(Math.min(3000, svg.getBoundingClientRect().width * 1.5) + "px");
      close.onclick = () => dialog.close();
      dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
      dialog.onclose = () => {
        svg.style.removeProperty("width");
        opener.style.removeProperty("height");
        opener.append(svg);
        dialog.remove();
      };
      dialog.showModal();
      scale(Math.max(viewport.clientWidth, 900) + "px");
    });
  }
});
