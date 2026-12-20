import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateRC, capacitorVoltage, rcCurve, rcTimeWindow,
} from "../../docs/assets/javascripts/labs/rc-step-response.mjs";

test("fixed-window plot resolves the exponential even when the window spans 500τ", () => {
  const model = calculateRC(1, 1, 5, 0);
  const curve = rcCurve(model, rcTimeWindow(model, "fixed", 0.5));
  assert.equal(curve.at(-1).timeSeconds, 0.5);
  assert.ok(curve.some(p => p.timeSeconds === 0.001 && Math.abs(p.voltage - 3.160603) < 1e-6));
  for (let i = 1; i < curve.length; i++) {
    const left = curve[i - 1], right = curve[i];
    assert.ok(left.timeSeconds < right.timeSeconds);
    const mid = (left.timeSeconds + right.timeSeconds) / 2;
    const interpolated = (left.voltage + right.voltage) / 2;
    assert.ok(Math.abs(interpolated - capacitorVoltage(model, mid)) < 0.001);
  }
});

test("F-04 and D26-Q use nanofarad values and finish at the selected endpoint", () => {
  for (const [r, nanoF, tauMicroS] of [[6.8, 4.7, 31.96], [10, 10, 100]]) {
    const model = calculateRC(r, nanoF / 1000, 1, 0);
    assert.ok(Math.abs(model.tauSeconds * 1e6 - tauMicroS) < 1e-10);
    const normalized = rcCurve(model, rcTimeWindow(model, "normalized"));
    assert.ok(Math.abs(normalized.at(-1).voltage - 0.993262) < 1e-6);
    const short = rcCurve(model, rcTimeWindow(model, "fixed", 10e-6));
    assert.equal(short.at(-1).timeSeconds, 10e-6);
  }
});
