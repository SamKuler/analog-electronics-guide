import assert from "node:assert/strict";
import test from "node:test";

import {
  rectifierModel,
  rectifierSamples,
  rectifierWaveform,
} from "../../docs/assets/javascripts/labs/rectifier-filter.mjs";


const nominal = {
  topology: "bridge",
  secondaryRmsVoltage: 9,
  frequencyHz: 50,
  diodeDropVoltage: 0.7,
  capacitanceMicroF: 1000,
  loadMilliAmp: 100,
  regulatorVoltage: 5,
  dropoutVoltage: 2,
};


test("bridge rectifier uses two diode drops and twice-line ripple frequency", () => {
  const model = rectifierModel(nominal);

  assert.ok(Math.abs(model.peakRectifiedVoltage - (9 * Math.SQRT2 - 1.4)) < 1e-12);
  assert.equal(model.rippleFrequencyHz, 100);
  assert.equal(model.diodeDrops, 2);
});


test("capacitor ripple estimate is load current divided by ripple frequency and capacitance", () => {
  const model = rectifierModel(nominal);

  assert.ok(Math.abs(model.rippleEstimateVoltage - 1) < 1e-12);
  assert.ok(Math.abs(model.valleyEstimateVoltage - (9 * Math.SQRT2 - 2.4)) < 1e-12);
  assert.equal(model.estimateRegulated, true);
});


test("low secondary voltage exposes dropout at the capacitor valley", () => {
  const model = rectifierModel({
    ...nominal,
    secondaryRmsVoltage: 5,
  });

  assert.equal(model.estimateRegulated, false);
  assert.ok(model.regulatorMarginEstimateVoltage < 0);
});


test("time samples show charging pulses and bounded regulator output", () => {
  const samples = rectifierSamples(nominal, 401);

  assert.equal(samples.length, 401);
  assert.ok(samples.some((point) => point.charging));
  assert.ok(samples.some((point) => !point.charging));
  assert.ok(samples.every((point) => point.capacitorVoltage >= 0));
  assert.ok(samples.every((point) => point.outputVoltage <= nominal.regulatorVoltage + 1e-12));
});


test("displayed nominal waveform is warmed to the same steady state as the metrics", () => {
  const model = rectifierModel(nominal);
  const samples = rectifierSamples(nominal, 401);

  assert.equal(model.estimateRegulated, true);
  assert.ok(samples.every((point) => (
    point.outputVoltage >= nominal.regulatorVoltage - 1e-12
  )));
  assert.ok(samples[0].capacitorVoltage > nominal.regulatorVoltage);
});


test("dropout boundary uses the same 601 points displayed, not the ripple estimate", () => {
  const { model, points, metrics } = rectifierWaveform({ ...nominal, regulatorVoltage: 8.4 }, 601);
  assert.equal(model.estimateRegulated, false);
  assert.equal(metrics.regulated, true);
  assert.equal(metrics.valleyVoltage, Math.min(...points.map((point) => point.capacitorVoltage)));
  assert.equal(metrics.peakVoltage, Math.max(...points.map((point) => point.capacitorVoltage)));
  assert.ok(Math.abs(metrics.valleyVoltage - 10.452) < 0.002);
  assert.ok(points.every((point) => point.outputVoltage === 8.4));
});


test("waveform metadata and regulator state agree across rectifier topologies and loads", () => {
  for (const topology of ["half", "full", "bridge"]) {
    for (const loadMilliAmp of [0, 100, 800]) {
      const { points, metrics } = rectifierWaveform({ ...nominal, topology, loadMilliAmp, regulatorVoltage: 8.4 }, 601);
      assert.equal(metrics.regulated, points.every((point) => point.outputVoltage === 8.4));
      assert.equal(metrics.rippleVoltage, metrics.peakVoltage - metrics.valleyVoltage);
      assert.ok(Math.abs(metrics.regulatorMarginVoltage - (metrics.valleyVoltage - 10.4)) < 1e-12);
    }
  }
});
