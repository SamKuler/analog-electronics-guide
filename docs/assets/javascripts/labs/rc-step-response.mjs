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
