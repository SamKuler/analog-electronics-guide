import assert from "node:assert/strict";
import test from "node:test";

import { pairCases, pairModel, pairSample } from "../../docs/assets/javascripts/labs/differential-pair.mjs";

function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≠ ${expected}`);
}

test("chapter 7: finite tail current follows emitter KCL, but equal drops cancel", () => {
  const values = pairCases["S-02"].values;
  const model = pairModel(values);
  const p = pairSample(model, values.vcm, values.vid);
  near(p.ve, 9.987, 0.0001);
  near(p.di1 + p.di2, p.ve / values.tailResistance);
  near(p.vo1, -1.17, 0.005);
  near(p.vo2, p.vo1);
  near(p.vod, 0);
  near(Math.abs(model.ad1 / model.ac1), 386.5);
  const larger = pairModel({ ...values, tailResistance: 40 });
  assert.ok(Math.abs(larger.ac1) < Math.abs(model.ac1));
  near(larger.ad, model.ad);
});

test("D27-Q and V: +5% on the left raises differential gain magnitude by 2.5%", () => {
  const values = pairCases["D27-Q"].values;
  const model = pairModel(values);
  const p = pairSample(model, values.vcm, values.vid);
  near(p.i1, 1.20);
  near(p.i2, 0.80);
  near(p.ve, 0);
  const mismatch = pairModel({ ...values, mismatch: 5 });
  near(mismatch.ad / model.ad, 1.025);
  const common = pairSample(mismatch, 10, 0);
  near(common.di1, common.di2);
  assert.ok(common.vod < 0);
  near(common.vod, common.vo2 * 0.05);
  const ideal = pairModel({ ...values, mismatch: 5, tailResistance: Infinity });
  near(pairSample(ideal, 10, 0).vod, 0);
  near(ideal.offset, -235);
});

test("S-03: ideal tail preserves the same opposite swings when both bases rise", () => {
  const values = pairCases["S-03"].values;
  const model = pairModel(values);
  const p = pairSample(model, 15, values.vid);
  near(p.i1 + p.i2, 1.2);
  near(p.di1, 11.58, 0.005);
  near(p.di2, -p.di1);
  near(p.vo1, -45.17, 0.005);
  near(p.vo2, -p.vo1);
  near(p.vod, -90.35, 0.005);
});

test("S-01: reconstruct both inputs and superpose the two output contributions", () => {
  const { vcm, vid, ...params } = pairCases["S-01"].values;
  const model = pairModel({ ...params, mismatch: -5 });
  const base = pairSample(model, vcm, vid);
  near(base.v1, 1205);
  near(base.v2, 1195);
  const mixed = pairSample(model, 10, vid);
  near(mixed.vo1, model.ad1 * vid + model.ac1 * 10);
  near(mixed.vod - base.vod, 10 * model.ac);
});
