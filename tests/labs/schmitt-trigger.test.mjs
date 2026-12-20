import assert from "node:assert/strict";
import test from "node:test";

import {
  moveInput, readSweep, schmittCases, schmittModel, schmittTrace,
} from "../../docs/assets/javascripts/labs/schmitt-trigger.mjs";

const chapter = schmittModel(schmittCases.CH5.values);

test("the same 0 V input retains either output until a threshold is crossed", () => {
  assert.equal(chapter.width, 3);
  const turns = [-3];
  for (const [input, expected] of [
    [0, 4], [1.9, 4], [1.91, -3.5], [0, -3.5], [-1.1, -3.5], [-1.11, 4], [0, 4],
  ]) {
    moveInput(turns, input);
    assert.equal(schmittTrace(chapter, turns).at(-1).output, expected);
  }
});

test("O-11 crosses between samples, with vertical jumps on both axes", () => {
  const model = schmittModel(schmittCases["O-11"].values);
  const points = schmittTrace(model, [-3, 3, -3]);
  const jumps = points.filter((p) => p.switched);
  assert.deepEqual(jumps.map((p) => [p.input, p.output]), [[1.79, -4.5], [-1.65, 4.1]]);
  for (const after of jumps) {
    const before = points[points.indexOf(after) - 1];
    assert.equal(before.travel, after.travel);
    assert.equal(before.input, after.input);
    assert.notEqual(before.output, after.output);
  }
  assert.equal(readSweep(points, 4.78).output, 4.1);
  assert.equal(readSweep(points, 4.80).output, -4.5);
  assert.equal(readSweep(points, 10.64).output, -4.5);
  assert.equal(readSweep(points, 10.66).output, 4.1);
  assert.equal(readSweep(points, 12).input, -3);
});

test("drag sampling density leaves the sweep intact; changing R2 replays the same inputs", () => {
  const turns = [-3];
  for (const v of [-2.4, -1, 0, 1.9, 2, 2, 1.5, 0]) moveInput(turns, v);
  const points = schmittTrace(chapter, turns);
  assert.deepEqual(points, schmittTrace(chapter, [-3, 2, 0]));
  assert.equal(points.at(-1).output, -3.5);
  const wider = schmittModel({ ...schmittCases.CH5.values, r2: 18 });
  assert.equal(wider.upper, 2.25);
  assert.equal(schmittTrace(wider, turns).at(-1).output, 4);
});
