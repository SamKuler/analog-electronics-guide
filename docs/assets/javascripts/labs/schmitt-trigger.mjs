export const schmittCases = {
  CH5: {
    label: "第 5 章 · 反相施密特",
    values: { r1: 18, r2: 12, reference: 0.5, high: 4, low: -3.5, input: -3 },
  },
  "O-11": {
    label: "O-11 · 非对称电平",
    values: { r1: 24, r2: 16, reference: 0.25, high: 4.1, low: -4.5, input: -3 },
  },
};

export function schmittModel({ r1, r2, reference, high, low }) {
  // Keep decimal slider values at a threshold on the original branch until crossed.
  const threshold = (output) => Number(((r2 * output + r1 * reference) / (r1 + r2)).toFixed(12));
  const upper = threshold(high);
  const lower = threshold(low);
  return { high, low, upper, lower, width: upper - lower, beta: r2 / (r1 + r2) };
}

// One vertex per reversal: drag speed and browser event rate do not set the time scale.
export function moveInput(turns, input) {
  const last = turns.at(-1);
  if (last === input) return;
  if (turns.length > 1 && (last - turns.at(-2)) * (input - last) > 0) turns.pop();
  turns.push(input);
}

// The sweep starts at −3 V, below either threshold for all control settings.
export function schmittTrace({ high, low, upper, lower }, turns) {
  const points = [{ input: turns[0], output: high, travel: 0 }];
  for (const input of turns.slice(1)) {
    const prev = points.at(-1);
    let output = prev.output;
    const rising = input > prev.input;
    const crossing = rising ? upper : lower;
    if (rising ? output === high && input > upper : output === low && input < lower) {
      const travel = prev.travel + Math.abs(crossing - prev.input);
      if (prev.input !== crossing) points.push({ input: crossing, output, travel });
      output = rising ? low : high;
      points.push({ input: crossing, output, travel, switched: true });
    }
    points.push({ input, output, travel: prev.travel + Math.abs(input - prev.input) });
  }
  return points;
}

export function readSweep(points, travel) {
  const nextIndex = points.findIndex((point) => point.travel >= travel);
  if (nextIndex < 0) return null;
  const next = points[nextIndex];
  if (next.travel === travel) return next;
  const prev = points[nextIndex - 1];
  const slope = Math.sign(next.input - prev.input);
  return { travel, input: prev.input + slope * (travel - prev.travel), output: prev.output };
}
