import test from "node:test";
import assert from "node:assert/strict";

import { ceBias, ceWave, faultMeasurements } from "../../docs/assets/javascripts/labs/ce-bias.mjs";

function close(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≈ ${expected}`);
}

test("A-02: loaded divider, gain chain and opposing peaks", () => {
  const { q, ac } = ceBias();
  close(q.ib * 1000, 12.612, 0.001);
  close(q.ic, 1.261, 0.0005);
  close(q.vc, 9.225, 0.0005);
  close(q.vce, 7.951, 0.0005);
  close((12 - q.vb) / 82, q.vb / 18 + q.ib);
  close(ac.gm, 48.70, 0.01);
  close(ac.rPi, 2.054, 0.001);
  close(ac.rIn, 1.803, 0.001);
  close(ac.stageGain, -87.81, 0.01);
  close(ac.totalGain, -65.88, 0.01);
  close(ac.vbeRatio, 0.232, 0.001);
  close(ac.up, 2.274, 0.001);
  close(ac.down, 7.751, 0.001);
  close(ceWave(ceBias(), 0.25).output, -0.527, 0.001);
  close(ceWave(ceBias(), 0.75).output, 0.527, 0.001);
});

test("A-03: RC moves Q along the constant-IC locus, RL affects only AC", () => {
  const original = ceBias();
  const { q, ac } = ceBias({ rc: 4.7 });
  close(q.ic, original.q.ic);
  close(q.vce, 4.798, 0.001);
  close(ac.stageGain, -155.7, 0.1);
  close(ac.peak, 0.935, 0.001);
  close(ac.up, 4.033, 0.001);
  close(ac.down, 4.598, 0.001);
  close(q.vc + ac.up, 10.105, 0.001);
  close(q.ic + ac.down / ac.rAc, 2.699, 0.001);
  const loaded = ceBias({ rc: 4.7, rl: 1 });
  assert.deepEqual(loaded.q, q);
  assert.ok(loaded.ac.up < ac.up);
});

test("D16-V: removing CE keeps DC, changes base gain and moves the emitter", () => {
  const { q, ac } = ceBias({ bypass: false });
  const bypassed = ceBias();
  assert.deepEqual(q, bypassed.q);
  close(ac.gm, bypassed.ac.gm);
  close(ac.stageGain, -1.750, 0.001);
  close(ac.rIn, 12.91, 0.01);
  close(ac.stageGain * ac.rBase / ac.rPi, -ac.gm * ac.rAc);
  const veAtLimit = q.ve + 1.01 * ac.down / ac.rAc;
  close(q.vc - ac.down - veAtLimit, 0.2);
  const vbAtEdge = q.vb + ac.edge / ac.rAc * ac.rBase / 100;
  close(q.vc - ac.edge, vbAtEdge);
  assert.ok(ac.edge < ac.down);
});

test("hard candidate limits apply separately to each half cycle", () => {
  const single = ceBias({ inputPeak: 50 });
  const pos = ceWave(single, 0.25);
  const neg = ceWave(single, 0.75);
  close(pos.output, pos.candidate);
  close(neg.output, single.ac.up);
  close(neg.ic, 0);
  const both = ceBias({ inputPeak: 150 });
  close(ceWave(both, 0.25).output, -both.ac.down);
  close(ceWave(both, 0.75).output, both.ac.up);
});

test("the active model stops at cutoff, zero BC bias, transition and deep saturation", () => {
  const cutoff = ceBias({ r2: 3 });
  close(cutoff.q.vc, 12);
  close(cutoff.q.ic, 0);
  assert.equal(cutoff.ac, null);
  const { q } = ceBias();
  const critical = (12 - q.vb) / q.ic;
  assert.ok(ceBias({ rc: critical - 0.01 }).ac);
  assert.equal(ceBias({ rc: critical }).ac, null);
  assert.equal(ceBias({ rc: critical + 0.01 }).ac, null);
  // At 8.4 kΩ the active extrapolation fails, but the 0.8/0.2 V model
  // asks for more base drive than the divider can deliver.
  assert.equal(ceBias({ rc: 8.4 }).q.region, "transition");
  const saturated = ceBias({ rc: 10 });
  assert.equal(saturated.ac, null);
  close(saturated.q.vce, 0.2);
  close(saturated.q.vb - saturated.q.ve, 0.8);
  close(saturated.q.ve / saturated.circuit.re, saturated.q.ib + saturated.q.ic);
  close((12 - saturated.q.vb) / 82, saturated.q.vb / 18 + saturated.q.ib);
  close((12 - saturated.q.vc) / 10, saturated.q.ic);
  assert.ok(saturated.q.ic < 100 * saturated.q.ib);
});

test("A-11: probe readings follow each actual DC and AC path", () => {
  const normal = faultMeasurements();
  const inputOpen = faultMeasurements("cin-open");
  close(inputOpen.before.ac, 8);
  close(inputOpen.b.dc, normal.b.dc);
  close(inputOpen.b.ac, 0);
  const short = faultMeasurements("cin-short");
  close(short.b.dc, short.before.dc);
  close((12 - short.b.dc) / 82, short.b.dc / 18 + short.b.dc / 0.6);
  assert.ok(short.b.ac > 0 && short.b.dc + short.b.ac / 1000 < 0.7);
  close(short.c.dc, 12);
  close(short.c.ac, 0);
  const outputOpen = faultMeasurements("cout-open");
  close(outputOpen.c.dc, normal.c.dc);
  assert.ok(outputOpen.c.ac > normal.c.ac);
  close(outputOpen.load.ac, 0);
  const unbypassed = faultMeasurements("ce-open");
  close(unbypassed.e.dc, normal.e.dc);
  assert.ok(unbypassed.e.ac > normal.e.ac);
  assert.ok(unbypassed.load.ac < normal.load.ac && unbypassed.load.ac > 0);
});
