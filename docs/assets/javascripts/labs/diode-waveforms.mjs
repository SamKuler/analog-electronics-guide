function finite(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}


function normalizedParameters(parameters = {}) {
  return {
    mode: ["rectifier", "negative", "limiter", "dual", "clamper"].includes(parameters.mode)
      ? parameters.mode
      : "rectifier",
    amplitude: Math.max(0, finite(parameters.amplitude, 5)),
    offset: finite(parameters.offset, 0),
    drop: Math.max(0, finite(parameters.drop, 0.7)),
    reference: finite(parameters.reference, 0),
    rcPeriods: Math.max(0.05, finite(parameters.rcPeriods, 10)),
    state: parameters.state === "startup" ? "startup" : "steady",
  };
}


export function diodeSample(parameters, phaseRadians) {
  const model = normalizedParameters(parameters);
  const phase = finite(phaseRadians, 0);
  if (model.mode === "dual") {
    // D-04: the triangle starts at its negative peak. Phase wraps every millisecond.
    const fraction = phase / (2 * Math.PI);
    const ramp = 1 - 4 * Math.abs(fraction - Math.floor(fraction) - 0.5);
    const input = model.offset + model.amplitude * ramp;
    const lower = -2 - model.drop;
    const threshold = 1.5 + model.drop;
    const output = Math.min(threshold, Math.max(input, lower));
    const branch = input >= threshold ? "D+" : input <= lower ? "D−" : "";
    return {phase, input, output, threshold, lower, branch, conducting: Boolean(branch)};
  }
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

  if (model.mode === "clamper" && model.state === "startup") {
    // Open load, uC(0−) = 0. The diode only adds shift at a new input minimum.
    const threshold = model.reference - model.drop;
    const trough = Math.min(phase, 3 * Math.PI / 2);
    const minimum = model.offset + model.amplitude * Math.min(0, Math.sin(trough));
    const storedShift = Math.max(0, threshold - minimum);
    const conducting = input === minimum && minimum <= threshold;
    const output = conducting ? threshold : input + storedShift;
    return {
      phase, input, output, conducting, threshold,
      capacitorVoltage: input - output,
      storedShift,
    };
  }

  if (model.mode === "clamper") {
    const { points } = clamperCycle(model, 5761);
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

  const sign = model.mode === "negative" ? -1 : 1;
  const threshold = sign * model.drop;
  const conducting = sign * input >= model.drop;
  return {
    phase,
    input,
    output: conducting ? input - threshold : 0,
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
  let gap;
  const advance = (phase) => {
    const input = model.offset + model.amplitude * Math.sin(phase);
    // OFF: C Δ(vi - vo)/Δt = vo/RL. ON: vo = Vref - VD.
    // Projecting the OFF candidate onto the diode constraint is equivalent
    // to requiring nonnegative diode current in this implicit time step.
    const candidate = (output + input - previousInput) / (1 + stepRatio);
    gap = candidate - threshold;
    const conducting = gap <= 0;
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
  const intervals = [];
  let start = point.conducting ? 0 : null;
  for (let index = 1; index <= stepsPerPeriod; index += 1) {
    const oldGap = gap;
    advance(index * phaseStep);
    // Interpolate the ON/OFF boundary on the solver grid, before decimation.
    if (point.conducting !== (start !== null)) {
      const crossing = (index - 1 + oldGap / (oldGap - gap)) * phaseStep;
      if (point.conducting) start = crossing;
      else {
        intervals.push([start, crossing]);
        start = null;
      }
    }
    if (index % subdivisions === 0) points.push(point);
  }
  if (start !== null) intervals.push([start, 2 * Math.PI]);
  return { points, intervals };
}


function conductionIntervals(model, threshold) {
  const { offset, amplitude } = model;
  const period = 2 * Math.PI;
  if (model.mode === "dual") {
    const crossing = v => Math.PI * Math.max(0, Math.min(1, (v - offset + amplitude) / (2 * amplitude)));
    const lo = crossing(-2 - model.drop);
    const hi = crossing(threshold);
    return [[0, lo], [hi, period - hi], [period - lo, period]].filter(([a,b]) => b > a);
  }
  if (model.mode === "negative") {
    // Mirror the ordinary positive half-wave intervals across the time axis origin.
    return conductionIntervals({...model, mode: "rectifier", offset: -offset}, -threshold)
      .reverse().map(([a,b]) => [period - b, period - a]);
  }
  if (model.mode === "clamper") {
    if (threshold <= offset - amplitude) return [];
    const start = threshold >= offset ? Math.PI : Math.PI - Math.asin((threshold - offset) / amplitude);
    return [[start, 3 * Math.PI / 2]];
  }
  if (threshold <= offset - amplitude) return [[0, period]];
  if (threshold >= offset + amplitude) return [];
  const alpha = Math.asin((threshold - offset) / amplitude);
  return alpha >= 0
    ? [[alpha, Math.PI - alpha]]
    : [[0, Math.PI - alpha], [period + alpha, period]];
}


export function diodeCycle(parameters, sampleCount = 241) {
  const model = normalizedParameters(parameters);
  const count = Math.max(3, Math.trunc(finite(sampleCount, 241)));
  let points, intervals;
  if (model.mode === "clamper" && model.state === "steady") {
    ({ points, intervals } = clamperCycle(model, count));
  } else {
    points = Array.from({ length: count }, (_, index) => {
      const phase = (index / (count - 1)) * 2 * Math.PI;
      return diodeSample(model, phase);
    });
    intervals = model.amplitude === 0
      ? (points[0].conducting ? [[0, 2 * Math.PI]] : [])
      : conductionIntervals(model, points[0].threshold);
    if (model.mode === "dual") {
      const phases = new Set([...points.map(p => p.phase), ...intervals.flat(), Math.PI]);
      points = [...phases].sort((a,b) => a-b).map(phase => diodeSample(model, phase));
    }
  }
  const duration = intervals.reduce((sum, [start, end]) => sum + end - start, 0);
  return { points, intervals, duty: duration / (2 * Math.PI) };
}


export function diodeWaveform(parameters, sampleCount = 241) {
  return diodeCycle(parameters, sampleCount).points;
}
