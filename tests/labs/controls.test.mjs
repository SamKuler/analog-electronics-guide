import assert from "node:assert/strict";
import test from "node:test";
import { validateNumericControls } from "../../docs/assets/javascripts/labs/controls.mjs";

const numberField = (value, min = "", max = "") => ({
  type: "number", valueAsNumber: value, min, max, disabled: false,
  attributes: {},
  setAttribute(name, value) { this.attributes[name] = value; },
});

test("empty, nonfinite and out-of-range inputs do not reach a lab render", () => {
  for (const value of [NaN, Infinity, -1, 0, 1e9]) {
    const field = numberField(value, "0.01", "100000000");
    const message = { hidden: true };
    assert.equal(validateNumericControls({ pole: field }, message), false);
    assert.equal(message.hidden, false);
    assert.equal(field.attributes["aria-invalid"], "true");
    assert.ok(Object.is(field.valueAsNumber, value));
  }
});

test("valid signed values and range endpoints clear the input warning", () => {
  const field = numberField(NaN, "-20", "20");
  const message = { hidden: true };
  validateNumericControls({ voltage: field }, message);
  for (const value of [-20, -0.5, 0, 20]) {
    field.valueAsNumber = value;
    assert.equal(validateNumericControls({ voltage: field }, message), true);
    assert.equal(message.hidden, true);
    assert.equal(field.attributes["aria-invalid"], "false");
  }
});

test("inactive controls cannot block another experiment mode", () => {
  const field = numberField(NaN, "0.1", "50");
  field.disabled = true;
  assert.equal(validateNumericControls({ rc: field, mode: { type: "select-one" } }, {}), true);
  assert.equal(field.attributes["aria-invalid"], "false");
});
