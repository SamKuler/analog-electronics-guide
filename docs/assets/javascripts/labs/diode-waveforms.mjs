function finite(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}


function normalizedParameters(parameters = {}) {
  return {
    mode: ["rectifier", "limiter", "clamper"].includes(parameters.mode)
      ? parameters.mode
      : "rectifier",
    amplitude: Math.max(0, finite(parameters.amplitude, 5)),
    offset: finite(parameters.offset, 0),
    drop: Math.max(0, finite(parameters.drop, 0.7)),
    reference: finite(parameters.reference, 0),
    rcPeriods: Math.max(0.05, finite(parameters.rcPeriods, 10)),
  };
}


export function diodeSample(parameters, phaseRadians) {
  const model = normalizedParameters(parameters);
  const phase = finite(phaseRadians, 0);
  const input = model.offset + model.amplitude * Math.sin(phase);

  if (model.mode === "limiter") {
    const threshold = model.reference + model.drop;
    const conducting = input >= threshold;
    return {
      phase,
      input,
      output: conducting ? threshold : input,
      conducting,
      threshold,
    };
  }

  if (model.mode === "clamper") {
    const points = clamperCycle(model, 5761);
    const position = ((phase % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI))
      / (2 * Math.PI) * (points.length - 1);
    const index = Math.floor(position);
    const fraction = position - index;
    const left = points[index];
    const right = points[Math.min(index + 1, points.length - 1)];
    const output = left.output + fraction * (right.output - left.output);
    return {
      phase,
      input,
      output,
      conducting: left.conducting && (fraction < 1e-10 || right.conducting),
      threshold: model.reference - model.drop,
      capacitorVoltage: input - output,
      storedShift: output - input,
    };
  }

  const threshold = model.drop;
  const conducting = input >= threshold;
  return {
    phase,
    input,
    output: conducting ? input - model.drop : 0,
    conducting,
    threshold,
  };
}


function clamperCycle(model, count) {
  const threshold = model.reference - model.drop;
  const subdivisions = Math.max(1, Math.ceil(5760 / (count - 1)));
  const stepsPerPeriod = subdivisions * (count - 1);
  const phaseStep = 2 * Math.PI / stepsPerPeriod;
  const tauInRadians = 2 * Math.PI * model.rcPeriods;
  const stepRatio = phaseStep / tauInRadians;

  // Start from the periodic OFF solution of the same backward-Euler circuit,
  // not an arbitrary capacitor reset. Two periods include any clamp contact;
  // that contact removes the initial-state dependence of subsequent cycles.
  const real = 1 + stepRatio - Math.cos(phaseStep);
  const imaginary = Math.sin(phaseStep);
  let output = Math.max(threshold, model.amplitude * imaginary * stepRatio
    / (real ** 2 + imaginary ** 2));
  let previousInput = model.offset;
  let point;
  const advance = (phase) => {
    const input = model.offset + model.amplitude * Math.sin(phase);
    // OFF: C Δ(vi - vo)/Δt = vo/RL. ON: vo = Vref - VD.
    // Projecting the OFF candidate onto the diode constraint is equivalent
    // to requiring nonnegative diode current in this implicit time step.
    const candidate = (output + input - previousInput) / (1 + stepRatio);
    const conducting = candidate <= threshold;
    output = Math.max(threshold, candidate);
    previousInput = input;
    point = {
      phase,
      input,
      output,
      conducting,
      threshold,
      capacitorVoltage: input - output,
      storedShift: output - input,
    };
    return point;
  };
  for (let index = -2 * stepsPerPeriod + 1; index <= 0; index += 1) {
    advance(index * phaseStep);
  }
  const points = [point];
  for (let index = 1; index <= stepsPerPeriod; index += 1) {
    advance(index * phaseStep);
    if (index % subdivisions === 0) points.push(point);
  }
  return points;
}


export function diodeWaveform(parameters, sampleCount = 241) {
  const model = normalizedParameters(parameters);
  const count = Math.max(3, Math.trunc(finite(sampleCount, 241)));

  if (model.mode !== "clamper") {
    return Array.from({ length: count }, (_, index) => {
      const phase = (index / (count - 1)) * 2 * Math.PI;
      return diodeSample(model, phase);
    });
  }

  return clamperCycle(model, count);
}
