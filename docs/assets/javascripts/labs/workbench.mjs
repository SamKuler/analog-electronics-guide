export function svgElement(name, attributes = {}, text = "") {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [attr, value] of Object.entries(attributes)) node.setAttribute(attr, value);
  if (text !== "") node.textContent = text;
  return node;
}

// Store physical samples, never pixels. The current plot owns both projections.
function drawReference(svg, { left, right, top, bottom, project }, samples) {
  const clip = svgElement("clipPath", { id: svg.id + "-comparison" });
  clip.append(svgElement("rect", {x: left, y: top, width: right - left, height: bottom - top}));
  const overlay = svgElement("g", {
    "clip-path": `url(#${clip.id})`, class: "bench-saved", "aria-hidden": true,
  });
  let path = "";
  let start = true;
  for (const point of samples) {
    const [x, y] = project(point);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      start = true;
      continue;
    }
    path += (start ? "M" : "L") + x + " " + y;
    start = false;
    if (point.marker) overlay.append(svgElement("circle", {cx: x, cy: y, r: 6}));
  }
  overlay.prepend(svgElement("path", { d: path }));
  svg.append(clip, overlay);
}

function createProbe(svg) {
  const probe = document.createElement("div");
  probe.className = "bench-probe";
  probe.innerHTML = `<output></output><input type="range" min="0" max="10000" value="2500" aria-label="沿横轴移动游标">`;
  svg.after(probe);
  const range = probe.querySelector("input");
  const line = svgElement("line", { class: "bench-cursor", "aria-hidden": true });
  const result = probe.querySelector("output");
  let axes;
  function update() {
    const f = Number(range.value) / Number(range.max);
    const x = axes.left + f * (axes.right - axes.left);
    line.setAttribute("x1", x);
    line.setAttribute("x2", x);
    result.textContent = axes.read(f);
    range.setAttribute("aria-valuetext", result.textContent);
  }
  function locate(event) {
    const {x} = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    range.value = (x - axes.left) / (axes.right - axes.left) * Number(range.max);
    update();
  }
  range.addEventListener("input", update);
  svg.addEventListener("pointerdown", locate);
  svg.style.touchAction = "pan-y pinch-zoom";
  svg.addEventListener("pointermove", locate);
  return options => {
    axes = options;
    line.setAttribute("y1", axes.top);
    line.setAttribute("y2", axes.bottom);
    svg.append(line);
    update();
  };
}

function createPrediction(host, prediction, id) {
  let previous;
  return () => {
    const [question, a, b, answer, why] = typeof prediction === "function" ? prediction(id) : prediction;
    if (question === previous) return;
    previous = question;
    const prompt = document.createElement("strong");
    prompt.textContent = question;
    const result = document.createElement("span");
    result.setAttribute("role", "status");
    host.replaceChildren(prompt);
    for (const [index, choice] of [a, b].entries()) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice;
      button.addEventListener("click", () => {
        for (const other of host.querySelectorAll("button")) other.setAttribute("aria-pressed", String(button === other));
        result.textContent = (index === answer ? "判断正确。 " : "正确选项是「" + [a, b][answer] + "」。 ") + why;
      });
      host.append(button);
    }
    host.append(result);
  };
}

export function setupLab({ fields, render, presets = {}, prediction }) {
  const toolbar = document.createElement("section");
  toolbar.className = "bench";
  toolbar.setAttribute("aria-label", "实验操作");
  toolbar.innerHTML = `
    <div class="bench-tools">
      <select aria-label="实验题设"><option value="">初始参数</option></select>
      <button type="button" data-action="reset">恢复题设</button>
      <button type="button" data-action="pin" aria-pressed="false">保留曲线</button>
      <button type="button" data-action="link">复制参数链接</button>
      <span role="status"></span>
    </div>
    <div class="bench-question"></div>`;
  document.querySelector("header").after(toolbar);
  for (const image of document.querySelectorAll(".circuit-context img")) {
    if (image.closest("a")) continue;
    const link = document.createElement("a");
    link.className = "circuit-original";
    link.href = image.src;
    link.setAttribute("aria-label", "打开电路原图");
    image.replaceWith(link);
    link.append(image);
    image.addEventListener("load", () => { link.href = image.src; });
  }
  const picker = toolbar.querySelector("select");
  const pin = toolbar.querySelector('[data-action="pin"]');
  const status = toolbar.querySelector('[role="status"]');
  const question = toolbar.querySelector(".bench-question");
  let showPrediction;
  const query = new URLSearchParams(location.search);
  for (const [id, preset] of Object.entries(presets)) picker.add(new Option(preset.label, id));
  picker.hidden = picker.length === 1;
  if (Object.hasOwn(presets, query.get("case"))) picker.value = query.get("case");

  const current = new Map();
  const pinned = new Map();
  const probes = new Map();
  const entries = Object.entries(fields);
  const valueOf = el => el.type === "checkbox" ? el.checked : el.value;
  const original = Object.fromEntries(entries.map(([name, el]) => [name, valueOf(el)]));
  function fill(useLink) {
    const values = { ...original, ...presets[picker.value]?.values };
    for (const [name, el] of entries) {
      const value = useLink && query.has(name) ? query.get(name) : values[name];
      if (el.type === "checkbox") {
        el.checked = String(value) === "true";
      } else {
        el.value = value;
        if (el.value === "" || el.validity.rangeUnderflow || el.validity.rangeOverflow) el.value = values[name];
      }
    }
    question.replaceChildren();
    showPrediction = createPrediction(question, prediction, picker.value);
    showPrediction();
  }
  function clearReference() {
    pinned.clear();
    pin.setAttribute("aria-pressed", "false");
    pin.textContent = "保留曲线";
    status.textContent = "";
  }
  function reset() {
    clearReference();
    current.clear();
    fill(false);
    render(true);
  }
  picker.addEventListener("change", () => {
    fill(false);
    render(true);
  });
  toolbar.querySelector('[data-action="reset"]').addEventListener("click", reset);
  pin.addEventListener("click", () => {
    if (pinned.size) {
      clearReference();
    } else {
      for (const [svg, { key, points }] of current) {
        if (svg.getClientRects().length) pinned.set(svg, { key, points: structuredClone(points) });
      }
      if (!pinned.size) {
        status.textContent = "当前模式没有可保留的曲线。";
        return;
      }
      pin.setAttribute("aria-pressed", "true");
      pin.textContent = "清除对照";
    }
    render();
  });
  toolbar.querySelector('[data-action="link"]').addEventListener("click", async () => {
    const url = new URL(location.pathname, location.origin);
    if (picker.value) url.searchParams.set("case", picker.value);
    for (const [name, el] of entries) {
      if (el.getAttribute("aria-invalid") === "true") {
        el.focus();
        status.textContent = "请先补全参数。";
        return;
      }
      url.searchParams.set(name, valueOf(el));
    }
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = "已复制当前参数链接。";
    } catch {
      status.textContent = url.href;
    }
  });

  function reference(svg, key) {
    const saved = pinned.get(svg);
    return saved && saved.key === key ? saved.points : [];
  }
  fill(true);
  for (const [, el] of entries) el.addEventListener("input", () => showPrediction());
  return {
    reference,
    plot(svg, options) {
      current.set(svg, options);
      const saved = reference(svg, options.key);
      if (saved.length) drawReference(svg, options, saved);
      if (pinned.size) {
        status.textContent = saved.length ? "紫色虚线为保留的曲线。" : "坐标不同，切回原模式可查看对照。";
      }
      if (!probes.has(svg)) probes.set(svg, createProbe(svg));
      probes.get(svg)(options);
    },
  };
}
