import { FORM_FIELDS } from "../data/connection-form.model";
import type { FormField } from "../data/connection-form.model";

/** Focuses the control named `name` inside `host`; false when it is not rendered. */
export function focusField(host: HTMLElement, name: FormField): boolean {
  const el = host.querySelector<HTMLElement>(`[formcontrolname="${name}"]`);
  el?.focus();
  return el !== null;
}

/** Focuses the first invalid control in tab order. */
export function focusFirstError(
  host: HTMLElement,
  form: { controls: Record<FormField, { invalid: boolean }> },
): void {
  const name = FORM_FIELDS.find((f) => form.controls[f].invalid);
  if (name) focusField(host, name);
}
