const byId = id => document.getElementById(id);
const diagram = document.querySelector(".diagram");
const picker = byId("case");
const gain = byId("gain");
const choices = byId("choices");
const reason = byId("reason");
const load = [81, 32, 16, 49];
const samplingResistor = [77, 50, 16, 46];
const inputs = [23, 11, 24, 30];
const seriesLoad = [78, 18, 16, 29];
const circuits = {
  a: {
    voltage: true, series: true,
    alt: "信号接同相端，输出经两个电阻接地，中点接反相端。",
    regions: [[60, 18, 17, 78], inputs, load],
    labels: ["分压支路", "双输入端", "负载"],
    sample: "分压网络跨接输出与地，v_f = v_o R_g/(R_f + R_g)。",
    mix: "输入端比较 v_s 和 v_f，误差电压为 v_s − v_f。",
  },
  b: {
    voltage: true, series: false,
    alt: "信号电流流进反相端，反馈电阻跨接反相端和输出端。",
    regions: [[60, 6, 30, 45], [18, 29, 16, 23], [79, 57, 16, 38]],
    labels: ["输出端到反馈电阻", "反相端节点", "负载"],
    sample: "反馈电阻连接输出端，i_f = (v_Σ − v_o)/R_f。负载电流无须流过它。",
    mix: "信号与返回支路共用求和点。按图中的箭头，流入前向级的电流为 i_s − i_f。",
  },
  c: {
    voltage: false, series: true,
    alt: "输出经负载和取样电阻接地，中点接反相端，信号接同相端。",
    regions: [samplingResistor, inputs, seriesLoad],
    labels: ["下方电阻", "双输入端", "负载"],
    sample: "负载电流流经 R_s，v_x = i_o R_s。虽然返回量是电压，它反映的是负载电流。",
    mix: "同相端接 v_s，反相端接 v_x，误差电压为 v_s − v_x。",
  },
  d: {
    voltage: false, series: false,
    alt: "信号电流与受控电流源接同相端，取样电阻接在负载和地之间。",
    regions: [samplingResistor, [18, 7, 16, 23], seriesLoad],
    labels: ["下方电阻", "同相端节点", "负载"],
    sample: "取样端为高阻，流过 R_s 的就是负载电流。虚线表示 v_x 控制受控源。",
    mix: "受控源从输入节点抽取 i_f = g v_x，误差电流为 i_s − i_f。",
  },
};
const questions = [
  "点选输出侧的取样支路",
  "取样信号反映哪一个输出量？",
  "点选信号与反馈量相比较的位置",
  "输入端如何形成误差？",
];
let stage;
let circuit;
function updateResistance() {
  const d = 1 + Number(gain.value);
  const { series, voltage } = circuit;
  byId("depth").textContent = "1 + " + gain.value + " = " + d;
  byId("input").textContent = "20 " + (series ? "× " : "÷ ") + d + " = " + Number((series ? 20*d : 20/d).toPrecision(5)) + " kΩ";
  byId("output").textContent = "800 " + (voltage ? "÷ " : "× ") + d + " = " + Number((voltage ? 800/d : 800*d).toPrecision(5)) + " Ω";
}

function advance() {
  reason.textContent = "";
  choices.replaceChildren();
  byId("prompt").textContent = questions[stage] || "辨认完成";
  if (stage === 4) {
    byId("result").hidden = false;
    byId("name").textContent = (circuit.voltage ? "电压" : "电流") + (circuit.series ? "串联" : "并联") + "负反馈";
    updateResistance();
    reason.textContent = "输入串联使输入电阻增大，并联使其减小。输出取电压会降低输出电阻，取电流会提高输出电阻。";
    return;
  }
  if (stage % 2 === 0) return;
  const sample = stage === 1;
  const options = sample ? ["输出电压", "负载电流"] : ["串联 · 电压作差", "并联 · 电流求和"];
  const correct = (sample ? circuit.voltage : circuit.series) ? 0 : 1;
  options.forEach((label, index) => {
    const button = document.createElement("button");
    button.textContent = label;
    button.onclick = () => {
      if (index !== correct) {
        reason.textContent = sample ? "取样元件中流过的是全部负载电流吗？" : "看两个信号分别接入两个端子，还是在一个节点列 KCL。";
        return;
      }
      const note = document.createElement("li");
      note.textContent = label + "。 " + (sample ? circuit.sample : circuit.mix);
      byId("notes").append(note);
      stage++;
      advance();
    };
    choices.append(button);
  });
  choices.firstChild.focus({ preventScroll: true });
}

function start() {
  stage = 0;
  const id = picker.value;
  circuit = circuits[id];
  byId("notes").replaceChildren();
  byId("result").hidden = true;
  gain.value = 15;
  const image = byId("circuit");
  image.src = "../assets/figures/feedback-quiz-" + id + ".svg";
  image.alt = circuit.alt;
  diagram.replaceChildren(image);
  // Number by position so the identity of the selected branch is independent of its label.
  const order = circuit.regions.map((_, i) => i).sort((a, b) =>
    circuit.regions[a][0] - circuit.regions[b][0] || circuit.regions[a][1] - circuit.regions[b][1]);
  order.forEach((index, n) => {
    const [x, y, w, h] = circuit.regions[index];
    const button = document.createElement("button");
    if (circuit.regions[index] === samplingResistor) button.dataset.sense = "";
    button.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
    button.setAttribute("aria-label", (n+1) + " " + circuit.labels[index]);
    const label = document.createElement("span");
    label.textContent = n + 1;
    button.append(label);
    button.onclick = () => {
      if (stage >= 4) return;
      if (stage % 2) {
        reason.textContent = "请先选择图旁的判断，再继续标记。";
      } else if (index !== stage / 2) {
        reason.textContent = stage === 0 ? "从输出沿返回信号找取样元件。区分负载和取样支路。" : "找到输入源与返回信号相遇的节点或端子对。";
      } else {
        button.dataset.found = "";
        stage++;
        advance();
      }
    };
    diagram.append(button);
  });
  advance();
}
const id = new URLSearchParams(location.search).get("case");
if (Object.hasOwn(circuits, id)) picker.value = id;
picker.onchange = start;
byId("reset").onclick = start;
byId("next").onclick = () => {
  picker.selectedIndex = (picker.selectedIndex + 1) % picker.length;
  start();
};
gain.oninput = updateResistance;
start();
