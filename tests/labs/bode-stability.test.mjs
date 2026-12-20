import assert from "node:assert/strict";
import test from "node:test";
import { calculateRC, capacitorVoltage, describeRCTransition, rcTimeWindow } from "../../docs/assets/javascripts/labs/rc-step-response.mjs";

import {
  loopResponse,
  stabilityMetrics,
  closedLoopStep,
} from "../../docs/assets/javascripts/labs/bode-stability.mjs";


test("one dominant pole contributes minus 3.0103 dB at its corner", () => {
  const response = loopResponse(
    { dcLoopGain: 1, pole1Hz: 100, pole2Hz: 1e15 },
    100,
  );

  assert.ok(Math.abs(response.magnitudeDb - (-3.0102999566)) < 1e-8);
  assert.ok(Math.abs(response.phaseDeg - (-45)) < 1e-8);
});


test("fixed RC time window keeps physical time unchanged when R or C changes", () => {
  const fast = calculateRC(1, 100, 5, 0);
  const slow = calculateRC(2, 100, 5, 0);
  const fixedFast = rcTimeWindow(fast, "fixed", 0.5);
  const fixedSlow = rcTimeWindow(slow, "fixed", 0.5);
  assert.deepEqual(fixedFast, fixedSlow);
  assert.equal(fixedFast.maximum, 0.5);
  assert.ok(capacitorVoltage(fast, 0.1) > capacitorVoltage(slow, 0.1));
  assert.ok(Math.abs(rcTimeWindow(slow, "normalized", 0.5).maximum - 1) < 1e-12);
  assert.ok(Math.abs(rcTimeWindow(fast, "normalized", 0.5).maximum - 0.5) < 1e-12);
});


test("RC response preserves initial voltage, time-constant units and direction", () => {
  const rising = calculateRC(1, 100, 5, 0);
  assert.ok(Math.abs(rising.tauSeconds - 0.1) < 1e-12);
  assert.equal(capacitorVoltage(rising, 0), 0);
  assert.ok(Math.abs(capacitorVoltage(rising, rising.tauSeconds) - 5 * (1 - Math.exp(-1))) < 1e-12);
  const falling = calculateRC(1, 100, -5, 2);
  assert.equal(capacitorVoltage(falling, 0), 2);
  assert.ok(capacitorVoltage(falling, 1) < 2);
  assert.ok(describeRCTransition(falling).startsWith("电压下降"));
  assert.equal(describeRCTransition(calculateRC(1, 100, 5, 5)), "无暂态 · 初值等于终值");
});


test("closed-loop poles determine damping independently of phase-margin heuristics", () => {
  const metrics = stabilityMetrics({ dcLoopGain: 3, pole1Hz: 10, pole2Hz: 10 });
  assert.ok(Math.abs(metrics.dampingRatio - 0.5) < 1e-12);
  assert.ok(Math.abs(metrics.naturalFrequencyRadPerSecond - 40 * Math.PI) < 1e-10);
  assert.equal(metrics.closedLoopDcGain, 0.75);
  assert.equal(metrics.stable, true);
});


test("two-pole unit step has correct final gain and underdamped peak", () => {
  const params = { dcLoopGain: 3, pole1Hz: 10, pole2Hz: 10 };
  const wn = 40 * Math.PI;
  const peakTime = Math.PI / (wn * Math.sqrt(0.75));
  const peak = closedLoopStep(params, peakTime);
  assert.equal(closedLoopStep(params, 0).output, 0);
  assert.ok(Math.abs(peak.output - 0.75 * (1 + Math.exp(-Math.PI / Math.sqrt(3)))) < 1e-12);
  assert.ok(Math.abs(closedLoopStep(params, 10).output - 0.75) < 1e-10);
});


test("critical and overdamped closed-loop steps retain their two-pole response", () => {
  const critical = { dcLoopGain: 16 / 9, pole1Hz: 1, pole2Hz: 9 };
  const wn = 10 * Math.PI;
  assert.ok(Math.abs(closedLoopStep(critical, 1 / wn).output - (16 / 25) * (1 - 2 / Math.E)) < 1e-12);
  const lowGain = { dcLoopGain: 0.5, pole1Hz: 10, pole2Hz: 100 };
  assert.ok(Math.abs(closedLoopStep(lowGain, 10).output - 1 / 3) < 1e-10);
  const values = Array.from({ length: 101 }, (_, index) => closedLoopStep(lowGain, index / 100).output);
  assert.ok(values.every((value, index) => !index || value >= values[index - 1]));
});


test("two poles approach minus 180 degrees above both corners", () => {
  const response = loopResponse(
    { dcLoopGain: 1000, pole1Hz: 10, pole2Hz: 100 },
    1e7,
  );

  assert.ok(response.phaseDeg < -179.99);
});


test("moving the second pole further below crossover increases its lag in this 80 dB loop", () => {
  const params = { dcLoopGain: 1e4, pole1Hz: 10 };
  const high = stabilityMetrics({ ...params, pole2Hz: 1e4 });
  const low = stabilityMetrics({ ...params, pole2Hz: 1e3 });
  assert.ok(high.crossoverHz / 1e4 < low.crossoverHz / 1e3);
  assert.ok(low.polePhasesDeg[0] > high.polePhasesDeg[0]);
  assert.ok(low.polePhasesDeg[1] < high.polePhasesDeg[1]);
  assert.ok(Math.abs(high.phaseMarginDeg - 17.983) < 0.001);
  assert.ok(Math.abs(low.phaseMarginDeg - 5.782) < 0.001);
});


test("lowering the second pole reduces phase margin", () => {
  const highSecondPole = stabilityMetrics({
    dcLoopGain: 1e4,
    pole1Hz: 10,
    pole2Hz: 1e7,
  });
  const lowSecondPole = stabilityMetrics({
    dcLoopGain: 1e4,
    pole1Hz: 10,
    pole2Hz: 1e3,
  });

  assert.equal(highSecondPole.hasCrossover, true);
  assert.equal(lowSecondPole.hasCrossover, true);
  assert.ok(lowSecondPole.phaseMarginDeg < highSecondPole.phaseMarginDeg);
  assert.ok(lowSecondPole.dampingRatio < highSecondPole.dampingRatio);
});


test("loop below unity reports no zero-decibel crossover", () => {
  const metrics = stabilityMetrics({
    dcLoopGain: 0.5,
    pole1Hz: 10,
    pole2Hz: 100,
  });

  assert.equal(metrics.hasCrossover, false);
  assert.equal(metrics.crossoverHz, null);
  assert.equal(metrics.status, "无 0 dB 交越");
});


test("loop exactly at unity has no positive-frequency crossover", () => {
  const metrics = stabilityMetrics({
    dcLoopGain: 1,
    pole1Hz: 10,
    pole2Hz: 100,
  });

  assert.equal(metrics.hasCrossover, false);
  assert.equal(metrics.crossoverHz, null);
  assert.equal(metrics.status, "无 0 dB 交越");
});


test("three coincident 1 rad/s poles cross −180° at √3 rad/s for all three gains", () => {
  for (const k of [1, 8, 27]) {
    const params = { model: "three", dcLoopGain: k };
    const response = loopResponse(params, Math.sqrt(3) / (2 * Math.PI));
    assert.ok(Math.abs(response.phaseDeg + 180) < 1e-10);
    assert.ok(Math.abs(response.magnitude - k / 8) < 1e-10);
    const metrics = stabilityMetrics(params);
    assert.equal(metrics.hasCrossover, k > 1);
    assert.equal(metrics.stable, k < 8);
    assert.equal(metrics.pairReal, k === 1 ? -0.5 : k === 8 ? 0 : 0.5);
    if (k === 8) assert.equal(metrics.phaseMarginDeg, 0);
    if (k === 27) assert.ok(metrics.phaseMarginDeg < 0);
  }
});


test("unit step settles, sustains or grows as the conjugate pair crosses the axis", () => {
  const y = (k, t) => closedLoopStep({ model: "three", dcLoopGain: k }, t).output;
  for (const k of [1, 8, 27]) {
    assert.equal(y(k, 0), 0);
    assert.ok(Math.abs(y(k, 0.001) * 6e9 / k - 1) < 0.001);
  }
  assert.ok(Math.abs(y(1, 40) - 0.5) < 1e-8);
  const period = 2 * Math.PI / Math.sqrt(3);
  assert.ok(Math.abs(y(8, 5 * period) - 2 / 9) < 1e-10);
  assert.ok(Math.abs(y(8, 5.5 * period) - 14 / 9) < 1e-10);
  const unstablePeriod = 4 * Math.PI / (3 * Math.sqrt(3));
  const deviation = n => y(27, n * unstablePeriod) - 27 / 28;
  assert.ok(Math.abs(deviation(3) / deviation(2) - Math.exp(unstablePeriod / 2)) < 1e-8);
});
