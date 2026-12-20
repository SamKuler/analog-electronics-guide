function finite(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}


function normalizedParameters(parameters = {}) {
  if (parameters.model === "three") {
    return { model: "three", dcLoopGain: parameters.dcLoopGain };
  }
  return {
    dcLoopGain: Math.max(0, finite(parameters.dcLoopGain, 1e4)),
    pole1Hz: Math.max(1e-12, finite(parameters.pole1Hz, 10)),
    pole2Hz: Math.max(1e-12, finite(parameters.pole2Hz, 1e5)),
  };
}


export function loopResponse(parameters, frequencyHz) {
  const model = normalizedParameters(parameters);
  const frequency = Math.max(0, finite(frequencyHz, 0));
  const ratios = model.model === "three"
    ? Array(3).fill(2 * Math.PI * frequency)
    : [frequency / model.pole1Hz, frequency / model.pole2Hz];
  const magnitude = ratios.reduce((gain, ratio) => gain / Math.hypot(1, ratio), model.dcLoopGain);
  const magnitudeDb = magnitude > 0
    ? 20 * Math.log10(magnitude)
    : Number.NEGATIVE_INFINITY;
  const polePhasesDeg = ratios.map(ratio => -Math.atan(ratio) * 180 / Math.PI);

  return {
    frequencyHz: frequency,
    magnitude,
    magnitudeDb,
    polePhasesDeg,
    phaseDeg: polePhasesDeg.reduce((sum, angle) => sum + angle, 0),
  };
}


function closedLoopMetrics(model) {
  const closedLoopDcGain = model.dcLoopGain / (1 + model.dcLoopGain);
  if (model.model === "three") {
    const root = Math.cbrt(model.dcLoopGain);
    return {
      closedLoopDcGain,
      realPole: -1 - root,
      pairReal: -1 + root / 2,
      pairImag: Math.sqrt(3) * root / 2,
      stable: root < 2,
    };
  }
  const omega1 = 2 * Math.PI * model.pole1Hz;
  const omega2 = 2 * Math.PI * model.pole2Hz;
  const naturalFrequencyRadPerSecond = Math.sqrt((1 + model.dcLoopGain) * omega1 * omega2);
  const dampingRatio = (omega1 + omega2) / (2 * naturalFrequencyRadPerSecond);
  return {
    naturalFrequencyRadPerSecond,
    dampingRatio,
    closedLoopDcGain,
    stable: true,
  };
}


export function stabilityMetrics(parameters) {
  const model = normalizedParameters(parameters);
  const closedLoop = closedLoopMetrics(model);
  if (model.dcLoopGain <= 1) {
    return {
      ...closedLoop,
      hasCrossover: false,
      crossoverHz: null,
      phaseMarginDeg: null,
      status: "无 0 dB 交越",
    };
  }

  if (model.model === "three") {
    const crossoverHz = Math.sqrt(Math.cbrt(model.dcLoopGain) ** 2 - 1) / (2 * Math.PI);
    const { phaseDeg, polePhasesDeg } = loopResponse(model, crossoverHz);
    return {
      ...closedLoop,
      hasCrossover: true,
      crossoverHz,
      polePhasesDeg,
      phaseMarginDeg: closedLoop.pairReal === 0 ? 0 : 180 + phaseDeg,
      status: closedLoop.pairReal < 0 ? "稳定" : closedLoop.pairReal > 0 ? "失稳" : "临界",
    };
  }

  let low = Math.min(model.pole1Hz, model.pole2Hz) * 1e-6;
  let high = Math.max(model.pole1Hz, model.pole2Hz) * 1e8;
  if (loopResponse(model, high).magnitude >= 1) {
    return {
      ...closedLoop,
      hasCrossover: false,
      crossoverHz: null,
      phaseMarginDeg: null,
      status: "交越超出显示范围",
    };
  }

  for (let iteration = 0; iteration < 100; iteration += 1) {
    const middle = Math.sqrt(low * high);
    if (loopResponse(model, middle).magnitude > 1) {
      low = middle;
    } else {
      high = middle;
    }
  }

  const crossoverHz = Math.sqrt(low * high);
  const atCrossover = loopResponse(model, crossoverHz);
  const phaseMarginDeg = 180 + atCrossover.phaseDeg;
  let status = "裕度充足";
  if (phaseMarginDeg < 30) {
    status = "低裕度";
  } else if (closedLoop.dampingRatio < 1) {
    status = "有振铃";
  }

  return {
    ...closedLoop,
    hasCrossover: true,
    crossoverHz,
    polePhasesDeg: atCrossover.polePhasesDeg,
    phaseMarginDeg,
    status,
  };
}


export function closedLoopStep(parameters, timeSeconds) {
  const model = normalizedParameters(parameters);
  const metrics = closedLoopMetrics(model);
  const time = Math.max(0, finite(timeSeconds, 0));
  if (model.model === "three") {
    // Y(s)=K/[s((s+1)³+K)] 在各闭环极点 p 的留数为 −(1+1/p)/3。
    const { realPole, pairReal: a, pairImag: b, closedLoopDcGain } = metrics;
    const d = a ** 2 + b ** 2;
    const realTerm = -(1 + 1 / realPole) / 3 * Math.exp(realPole * time);
    const pairTerm = -2 / 3 * Math.exp(a * time) * (
      (1 + a / d) * Math.cos(b * time) + b / d * Math.sin(b * time)
    );
    return { timeSeconds: time, output: time === 0 ? 0 : closedLoopDcGain + realTerm + pairTerm };
  }
  const normalizedTime = metrics.naturalFrequencyRadPerSecond * time;
  const damping = metrics.dampingRatio;
  let normalizedOutput;
  if (Math.abs(damping - 1) < 1e-8) {
    normalizedOutput = 1 - (1 + normalizedTime) * Math.exp(-normalizedTime);
  } else if (damping < 1) {
    const frequency = Math.sqrt(1 - damping ** 2);
    normalizedOutput = 1 - Math.exp(-damping * normalizedTime) * (
      Math.cos(frequency * normalizedTime)
      + damping / frequency * Math.sin(frequency * normalizedTime)
    );
  } else {
    const sum = damping + Math.sqrt(damping ** 2 - 1);
    const slowPole = -1 / sum;
    const fastPole = -sum;
    normalizedOutput = 1 + (
      fastPole * Math.exp(slowPole * normalizedTime)
      - slowPole * Math.exp(fastPole * normalizedTime)
    ) / (slowPole - fastPole);
  }
  return {
    timeSeconds: time,
    normalizedTime,
    output: metrics.closedLoopDcGain * normalizedOutput,
  };
}
