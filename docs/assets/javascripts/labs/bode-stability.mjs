function finite(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}


function normalizedParameters(parameters = {}) {
  return {
    dcLoopGain: Math.max(0, finite(parameters.dcLoopGain, 1e4)),
    pole1Hz: Math.max(1e-12, finite(parameters.pole1Hz, 10)),
    pole2Hz: Math.max(1e-12, finite(parameters.pole2Hz, 1e5)),
  };
}


export function loopResponse(parameters, frequencyHz) {
  const model = normalizedParameters(parameters);
  const frequency = Math.max(0, finite(frequencyHz, 0));
  const ratio1 = frequency / model.pole1Hz;
  const ratio2 = frequency / model.pole2Hz;
  const magnitude = model.dcLoopGain / Math.sqrt(
    (1 + ratio1 ** 2) * (1 + ratio2 ** 2),
  );
  const magnitudeDb = magnitude > 0
    ? 20 * Math.log10(magnitude)
    : Number.NEGATIVE_INFINITY;
  const phaseDeg = -(
    Math.atan(ratio1) + Math.atan(ratio2)
  ) * 180 / Math.PI;

  return {
    frequencyHz: frequency,
    magnitude,
    magnitudeDb,
    phaseDeg,
  };
}


export function stabilityMetrics(parameters) {
  const model = normalizedParameters(parameters);
  const omega1 = 2 * Math.PI * model.pole1Hz;
  const omega2 = 2 * Math.PI * model.pole2Hz;
  const naturalFrequencyRadPerSecond = Math.sqrt((1 + model.dcLoopGain) * omega1 * omega2);
  const dampingRatio = (omega1 + omega2) / (2 * naturalFrequencyRadPerSecond);
  const closedLoop = {
    naturalFrequencyRadPerSecond,
    dampingRatio,
    closedLoopDcGain: model.dcLoopGain / (1 + model.dcLoopGain),
    stable: true,
  };
  if (model.dcLoopGain <= 1) {
    return {
      ...closedLoop,
      hasCrossover: false,
      crossoverHz: null,
      phaseMarginDeg: null,
      status: "无 0 dB 交越",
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
  } else if (dampingRatio < 1) {
    status = "有振铃";
  }

  return {
    ...closedLoop,
    hasCrossover: true,
    crossoverHz,
    phaseMarginDeg,
    status,
  };
}


export function closedLoopStep(parameters, timeSeconds) {
  const metrics = stabilityMetrics(parameters);
  const time = Math.max(0, finite(timeSeconds, 0));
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
