import assert from "node:assert/strict";
import test from "node:test";
import { feedbackCases, calculateFeedback, outputAt } from "../../docs/assets/javascripts/labs/opamp-feedback.mjs";

const o03 = feedbackCases["O-03"].values;
const o12 = feedbackCases["O-12"].values;

test("the finite-A bench retains its low-frequency gain and symmetric hard rails", () => {
  const base = {
    experiment: "basic", mode: "inverting", inputResistance: 10, feedbackResistance: 40,
    openLoopGain: 100000, supplyRail: 12, inputAmplitude: 0.5,
  };
  const linear = calculateFeedback(base);
  assert.equal(linear.idealGain, -4);
  assert.ok(Math.abs(linear.finiteGain + 400000 / 100005) < 1e-12);
  assert.ok(Math.abs(outputAt(linear, Math.PI / 2) + 1.9999) < 1e-6);
  const clipped = calculateFeedback({ ...base, inputAmplitude: 4 });
  assert.equal(outputAt(clipped, Math.PI / 2), -12);
  assert.equal(outputAt(clipped, -Math.PI / 2), 12);
  assert.ok(calculateFeedback({ ...base, mode: "noninverting" }).finiteGain > 4.99);
});

test("O-03 checks the ideal candidate, then estimates small-signal attenuation and lag", () => {
  const result = calculateFeedback(o03);
  assert.ok(Math.abs(result.idealPeak - 5.70732) < 1e-5);
  assert.ok(Math.abs(result.outputCurrent - 1.36067) < 0.001);
  assert.ok(Math.abs(result.bandwidth - 138.98) < 0.01);
  assert.ok(Math.abs(result.slewRequired - 0.287) < 0.001);
  assert.deepEqual(result.failed, []);
  assert.ok(Math.abs(result.smallSignalPeak - 5.70) < 0.005);
  assert.ok(Math.abs(result.lagDegrees - 3.3) < 0.01);
  assert.deepEqual(calculateFeedback({ ...o03, inputAmplitude: 2 }).failed, ["swing"]);
});

test("O-12 lowering frequency resolves slew but not current; plot keeps the ideal candidate", () => {
  const result = calculateFeedback(o12);
  assert.equal(result.idealPeak, 8);
  assert.equal(result.outputCurrent, 8.08);
  assert.equal(result.bandwidth, 100);
  assert.ok(Math.abs(result.slewRequired - 1.00531) < 0.00001);
  assert.deepEqual(result.failed, ["current", "slew"]);
  assert.equal(outputAt(result, Math.PI / 2), -8);
  assert.deepEqual(calculateFeedback({ ...o12, frequency: 5 }).failed, ["current"]);
  assert.deepEqual(calculateFeedback({ ...o12, inputAmplitude: 0.2 }).failed, []);
  assert.deepEqual(calculateFeedback({ ...o12, inputAmplitude: 0.01, frequency: 110 }).failed, ["bandwidth"]);
});

test("noninverting input sets the common mode; the feedback divider carries output current", () => {
  const result = calculateFeedback({ ...o03, mode: "noninverting", commonMode: 1 });
  assert.equal(result.commonModePeak, 1.2);
  assert.deepEqual(result.failed, ["commonMode"]);
  assert.ok(Math.abs(result.feedbackCurrent - 1.2 / 8.2) < 1e-10);
});
