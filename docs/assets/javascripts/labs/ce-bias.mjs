// 电压 V、电流 mA、电阻 kΩ、跨导 mS；信号源和探头的交流峰值用 mV。
const nominal = {
  vcc: 12, r1: 82, r2: 18, rc: 2.2, re: 1, rs: 0.6, rl: 10,
  beta: 100, inputPeak: 8, bypass: true,
};
const vBE = 0.70;
const vBEsat = 0.80;
const vSat = 0.20;
const vT = 0.0259;
const parallel = (a, b) => 1 / (1 / a + 1 / b);

function biasPoint({ vcc, r1, r2, rc, re, beta }) {
  const vTh = vcc * r2 / (r1 + r2);
  const rTh = parallel(r1, r2);
  if (vTh <= vBE) {
    return { vTh, rTh, region: "cutoff", ib: 0, ic: 0, ve: 0, vb: vTh, vc: vcc, vce: vcc };
  }
  const ib = (vTh - vBE) / (rTh + (beta + 1) * re);
  const ic = beta * ib;
  const ve = (beta + 1) * ib * re;
  const vc = vcc - ic * rc;
  const vce = vc - ve;
  if (vce <= vSat) {
    // 充分驱动下改用双恒压降，由 VE/RE = IB + IC 联立两个外回路。
    const e = ((vTh - vBEsat) / rTh + (vcc - vSat) / rc) / (1 / rTh + 1 / rc + 1 / re);
    const base = (vTh - vBEsat - e) / rTh;
    const collector = (vcc - vSat - e) / rc;
    if (base > 0 && collector >= 0 && collector < beta * base) {
      return {
        vTh, rTh, region: "saturated", ve: e, vb: e + vBEsat, vc: e + vSat, vce: vSat,
        ib: base, ic: collector,
      };
    }
  }
  const region = Math.abs(vce - vBE) < 1e-10 ? "boundary" : vce > vBE ? "active" : "transition";
  return { vTh, rTh, region, ib, ic, ve, vb: ve + vBE, vc, vce };
}

export function ceBias(params = {}) {
  const circuit = { ...nominal, ...params };
  const q = biasPoint(circuit);
  if (q.region !== "active") return { circuit, q, ac: null };

  const { beta, rc, re, rs, rl, inputPeak, bypass } = circuit;
  const gm = q.ic / vT;
  const rPi = beta / gm;
  const rAc = parallel(rc, rl);
  const rEmitter = bypass ? 0 : re;
  const rBase = rPi + (beta + 1) * rEmitter;
  const rIn = parallel(q.rTh, rBase);
  const sourceFactor = rIn / (rs + rIn);
  const stageGain = -beta * rAc / rBase;
  const totalGain = stageGain * sourceFactor;
  const peak = -totalGain * inputPeak / 1000;
  const vbeRatio = inputPeak / 1000 * sourceFactor * rPi / rBase / vT;

  // ΔvC = −ΔiC R_AC；分别跟踪 ΔvB 和 ΔvE，解 VC = VB 及 VC = VE + 0.20 V。
  const up = q.ic * rAc;
  const edge = (q.vc - q.vb) * rAc / (rAc + rBase / beta);
  const down = (q.vce - vSat) * rAc / (rAc + (1 + 1 / beta) * rEmitter);
  return {
    circuit, q,
    ac: { gm, rPi, rAc, rBase, rIn, sourceFactor, stageGain, totalGain, peak, vbeRatio, up, edge, down },
  };
}

export function ceWave({ circuit, q, ac }, cycle) {
  const input = circuit.inputPeak * Math.sin(2 * Math.PI * cycle);
  const candidate = ac.totalGain * input / 1000;
  const output = Math.max(-ac.down, Math.min(ac.up, candidate));
  return { cycle, input, candidate, output, vc: q.vc + output, ic: q.ic - output / ac.rAc };
}

export function faultMeasurements(fault) {
  const { rs, inputPeak } = nominal;
  const { q, ac } = ceBias({
    bypass: fault !== "ce-open",
    rl: fault === "cout-open" ? Infinity : nominal.rl,
    inputPeak: fault === "cin-open" ? 0 : inputPeak,
  });
  if (fault === "cin-short") {
    // 源直流为零，Rs 经短路电容接入分压器。图 4-9 的 B 点在整个周期均低于 0.70 V。
    const b = { dc: q.vTh * rs / (q.rTh + rs), ac: inputPeak * q.rTh / (q.rTh + rs) };
    return { before: b, b, e: { dc: 0, ac: 0 }, c: { dc: nominal.vcc, ac: 0 }, load: { dc: 0, ac: 0 } };
  }
  const vb = fault === "cin-open" ? 0 : inputPeak * ac.sourceFactor;
  return {
    before: { dc: 0, ac: fault === "cin-open" ? inputPeak : vb },
    b: { dc: q.vb, ac: vb },
    e: { dc: q.ve, ac: vb * (1 - ac.rPi / ac.rBase) },
    c: { dc: q.vc, ac: 1000 * ac.peak },
    load: { dc: 0, ac: fault === "cout-open" ? 0 : 1000 * ac.peak },
  };
}
