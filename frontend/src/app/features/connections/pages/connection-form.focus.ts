import type { FormField } from "../data/connections.facade";
import { FORM_FIELDS } from "../data/connections.facade";

/** Focuses the control named `name` inside `host`; false when it is not rendered. */
export function focusField(host: HTMLElement, name: FormField): boolean {
  const control = host.querySelector<HTMLElement>(
    `[formcontrolname="${name}"]`,
  );
  if (!control) return false;
  const target =
    control.tagName.toLowerCase() === "dsw-form-field"
      ? (control.querySelector<HTMLElement>("input, textarea, mat-select") ??
        control)
      : control;
  target.focus();
  return true;
}

/** Focuses the first invalid control in tab order. */
export function focusFirstError(
  host: HTMLElement,
  form: { controls: Record<FormField, { invalid: boolean }> },
): void {
  const name = FORM_FIELDS.find((f) => form.controls[f].invalid);
  if (name) focusField(host, name);
}
