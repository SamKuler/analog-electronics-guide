import assert from "node:assert/strict";
import test from "node:test";

import {
  diodeSample,
  diodeWaveform,
} from "../../docs/assets/javascripts/labs/diode-waveforms.mjs";


test("half-wave rectifier blocks a negative half-cycle", () => {
  const point = diodeSample(
    { mode: "rectifier", amplitude: 5, offset: 0, drop: 0.7, reference: 0 },
    3 * Math.PI / 2,
  );

  assert.equal(point.output, 0);
  assert.equal(point.conducting, false);
});


test("half-wave rectifier subtracts the forward drop while conducting", () => {
  const point = diodeSample(
    { mode: "rectifier", amplitude: 5, offset: 0, drop: 0.7, reference: 0 },
    Math.PI / 2,
  );

  assert.ok(Math.abs(point.output - 4.3) < 1e-12);
  assert.equal(point.conducting, true);
});


test("upper limiter clamps above reference plus diode drop", () => {
  const point = diodeSample(
    { mode: "limiter", amplitude: 5, offset: 0, drop: 0.7, reference: 2 },
    Math.PI / 2,
  );

  assert.equal(point.output, 2.7);
  assert.equal(point.conducting, true);
});


test("memoryless diode modes assign the zero-current boundary to ON continuously", () => {
  for (const mode of ["rectifier", "limiter"]) {
    const reference = mode === "limiter" ? 2 : 0;
    const threshold = reference + 0.7;
    const sample = (offset) => diodeSample({ mode, amplitude: 0, offset, reference, drop: 0.7 }, 0);
    const at = sample(threshold);
    const below = sample(threshold - 1e-6);
    const above = sample(threshold + 1e-6);
    assert.equal(at.conducting, true);
    assert.equal(below.conducting, false);
    assert.equal(above.conducting, true);
    assert.ok(Math.abs(at.output - below.output) <= 1.01e-6);
    assert.ok(Math.abs(at.output - above.output) <= 1.01e-6);
  }
});


test("positive clamper uses anode reference minus the forward drop", () => {
  const point = diodeSample(
    { mode: "clamper", amplitude: 4, offset: 1, drop: 0.6, reference: 0 },
    3 * Math.PI / 2,
  );

  assert.equal(point.threshold, -0.6);
  assert.ok(point.output >= point.threshold);
  assert.ok(point.output < -0.59);
});


test("finite clamp time constant produces more droop than a large one", () => {
  const fast = diodeWaveform(
    { mode: "clamper", amplitude: 4, offset: 0, drop: 0.7, reference: 0, rcPeriods: 1 },
    241,
  );
  const slow = diodeWaveform(
    { mode: "clamper", amplitude: 4, offset: 0, drop: 0.7, reference: 0, rcPeriods: 20 },
    241,
  );
  const positivePeakIndex = 60;

  assert.ok(fast[positivePeakIndex].output < slow[positivePeakIndex].output);
});


test("large RC clamper approaches -0.7 to 9.3 V without crossing the diode boundary", () => {
  const points = diodeWaveform({ mode: "clamper", rcPeriods: 1000 }, 1441);
  assert.ok(Math.abs(Math.min(...points.map((point) => point.output)) + 0.7) < 1e-12);
  assert.ok(Math.abs(Math.max(...points.map((point) => point.output)) - 9.3) < 0.01);
});


test("clamper evolves capacitor state through ON and OFF, without negative-peak resets", () => {
  for (const rcPeriods of [0.1, 1, 10, 50]) {
    for (const reference of [-4, 0, 3]) {
      const points = diodeWaveform({ mode: "clamper", rcPeriods, reference }, 1441);
      assert.ok(points.every((point) => point.output >= reference - 0.7));
      for (const [index, point] of points.entries()) {
        assert.ok(Math.abs(point.capacitorVoltage - (point.input - point.output)) < 1e-12);
        if (point.conducting) assert.equal(point.output, point.threshold);
        if (index) assert.ok(Math.abs(point.output - points[index - 1].output) < 0.08);
      }
      assert.ok(Math.abs(points[0].output - points.at(-1).output) < 1e-7);
    }
  }
});


test("series capacitor blocks input DC in the periodic loaded clamper", () => {
  const low = diodeWaveform({ mode: "clamper", offset: -5 }, 361);
  const high = diodeWaveform({ mode: "clamper", offset: 7 }, 361);
  low.forEach((point, index) => assert.ok(Math.abs(point.output - high[index].output) < 1e-10));
});


test("loaded clamper satisfies discrete KCL and one-way diode current", () => {
  const rcPeriods = 1;
  const points = diodeWaveform({ mode: "clamper", rcPeriods }, 5761);
  for (let index = 1; index < points.length; index += 1) {
    const point = points[index];
    const previous = points[index - 1];
    const diodeCurrentTimesR = point.output - 2 * Math.PI * rcPeriods
      * (point.capacitorVoltage - previous.capacitorVoltage) / (point.phase - previous.phase);
    assert.ok(diodeCurrentTimesR >= -1e-8);
    if (!point.conducting) assert.ok(Math.abs(diodeCurrentTimesR) < 1e-8);
  }
});
