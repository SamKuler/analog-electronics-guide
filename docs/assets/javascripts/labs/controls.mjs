// Keep partially edited or out-of-range fields out of both the model and axes.
// Do not replace the user's input: they must be able to type a minus sign or
// clear a field before entering its next value.
export function validateNumericControls(fields, message) {
  const problems = [];
  for (const field of Object.values(fields)) {
    if (field.type !== "number") continue;
    const value = field.valueAsNumber;
    const invalid = !field.disabled && (
      !Number.isFinite(value)
      || (field.min !== "" && value < Number(field.min))
      || (field.max !== "" && value > Number(field.max))
    );
    field.setAttribute("aria-invalid", String(invalid));
    if (invalid) {
      const label = field.labels?.[0]?.querySelector("span")?.cloneNode(true);
      const unit = label?.querySelector("small")?.textContent || "";
      label?.querySelector("small")?.remove();
      const name = label?.textContent.trim() || "参数";
      const range = field.min && field.max ? `${field.min}～${field.max}`
        : field.min ? `不小于 ${field.min}` : field.max ? `不大于 ${field.max}` : "有效数值";
      problems.push(`${name}：请填写${range} ${unit}`.trim());
    }
  }
  const valid = problems.length === 0;
  message.textContent = valid ? "" : problems.join("；") + "。图表保留上次的有效结果。";
  message.hidden = valid;
  return valid;
}
