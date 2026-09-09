// Keep partially edited or out-of-range fields out of both the model and axes.
// Do not replace the user's input: they must be able to type a minus sign or
// clear a field before entering its next value.
export function validateNumericControls(fields, message) {
  let valid = true;
  for (const field of Object.values(fields)) {
    if (field.type !== "number") continue;
    const value = field.valueAsNumber;
    const invalid = !field.disabled && (
      !Number.isFinite(value)
      || (field.min !== "" && value < Number(field.min))
      || (field.max !== "" && value > Number(field.max))
    );
    field.setAttribute("aria-invalid", String(invalid));
    valid = valid && !invalid;
  }
  message.hidden = valid;
  return valid;
}
