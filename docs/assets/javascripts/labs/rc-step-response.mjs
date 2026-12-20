export function calculateRC(resistanceKOhm, capacitanceMicroF, finalVoltage, initialVoltage) {
  const resistanceOhm = resistanceKOhm * 1000;
  const capacitanceFarad = capacitanceMicroF * 1e-6;
  const tauSeconds = resistanceOhm * capacitanceFarad;
  const voltageAtTau = finalVoltage + (initialVoltage - finalVoltage) * Math.exp(-1);
  return { resistanceOhm, capacitanceFarad, tauSeconds, finalVoltage, initialVoltage, voltageAtTau };
}


export function capacitorVoltage(model, timeSeconds) {
  if (timeSeconds < 0) return model.initialVoltage;
  return model.finalVoltage + (model.initialVoltage - model.finalVoltage) * Math.exp(-timeSeconds / model.tauSeconds);
}


export function describeRCTransition(model) {
  const delta = model.finalVoltage - model.initialVoltage;
  if (Math.abs(delta) < 1e-9) return "无暂态 · 初值等于终值";
  return `${delta > 0 ? "电压上升" : "电压下降"} · 完成总变化的 63.2%`;
}


export function rcTimeWindow(model, mode, durationSeconds) {
  const maximum = mode === "normalized" ? 5 * model.tauSeconds : durationSeconds;
  return { minimum: -0.08 * maximum, maximum };
}


export function rcCurve(model, { minimum, maximum }) {
  const points = [{ timeSeconds: minimum, voltage: model.initialVoltage }];
  // Sample in units of τ so every integer τ is a vertex even on a long sweep.
  // Beyond 12τ the remaining change is under 0.00062% of the full swing.
  const step = model.tauSeconds / 32;
  for (let i = 0; i <= 12 * 32 && i * step < maximum; i++) {
    const timeSeconds = i * step;
    points.push({ timeSeconds, voltage: capacitorVoltage(model, timeSeconds) });
  }
  points.push({ timeSeconds: maximum, voltage: capacitorVoltage(model, maximum) });
  return points;
}
