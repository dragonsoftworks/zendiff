import type { AbstractControl, ValidationErrors } from "@angular/forms";
import { FormControl, FormGroup, Validators } from "@angular/forms";
import type { ProviderKind } from "../../../api/model/providerKind";
import type { ConnectionResponse } from "./connections.facade";
import { safeHttpUrl } from "../../../shared/util/app-error";

/** The form controls, in tab order; the names equal the request record's components. */
export enum FormField {
  Provider = "providerKind",
  ServerUrl = "serverUrl",
  Project = "project",
  Token = "token",
  Name = "name",
}

export const FORM_FIELDS: readonly FormField[] = [
  FormField.Provider,
  FormField.ServerUrl,
  FormField.Project,
  FormField.Token,
  FormField.Name,
];

/** A valid https URL, or undefined (the backend rejects http). */
export function parseServerUrl(value: string): URL | undefined {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}

export function validUrl(
  control: AbstractControl<string>,
): ValidationErrors | null {
  const value = control.value.trim();
  return value === "" || parseServerUrl(value) ? null : { url: true };
}

export function required(
  control: AbstractControl<string>,
): ValidationErrors | null {
  return control.value.trim() === "" ? { required: true } : null;
}

/** The text under a field for its validation errors; "" when valid. */
export function fieldMessage(
  name: FormField,
  errors: ValidationErrors | null,
): string {
  if (!errors) return "";
  if (typeof errors["server"] === "string") return errors["server"];
  if (errors["required"]) {
    switch (name) {
      case FormField.ServerUrl:
        return $localize`:@@connections.form.error.url-required:Enter the server URL.`;
      case FormField.Project:
        return $localize`:@@connections.form.error.project-required:Enter the project.`;
      case FormField.Token:
        return $localize`:@@connections.form.error.token-required:Enter the token.`;
      case FormField.Provider:
      case FormField.Name:
        return $localize`:@@connections.form.error.required:Enter a value.`;
    }
  }
  if (errors["url"])
    return $localize`:@@connections.form.error.url-invalid:Enter a full URL starting with https://.`;
  return "";
}

const SERVER_URL_TOKEN = "{serverUrl}";

/** Non-blank scope display names joined for UI hints and error messages; undefined when empty. */
export function formatScopes(
  scopes: readonly string[] | undefined,
): string | undefined {
  if (!scopes) return undefined;
  const cleaned = scopes.map((s) => s.trim()).filter((s) => s.length > 0);
  return cleaned.length > 0 ? cleaned.join(", ") : undefined;
}

/** The provider's token page, built from its template and the entered server URL; http/https only. */
export function tokenPageUrl(
  serverUrl: string,
  template: string | undefined,
): string | undefined {
  if (!template) return undefined;
  const url = parseServerUrl(serverUrl);
  if (!url) return undefined;
  const base = `${url.origin}${url.pathname}`.replace(/\/+$/, "");
  return safeHttpUrl(template.replaceAll(SERVER_URL_TOKEN, () => base));
}

/** The name shown when the Name field is left empty: `{org} / {project}`. */
export function defaultName(serverUrl: string, project: string): string {
  const url = parseServerUrl(serverUrl);
  const org = url
    ? (url.pathname.split("/").filter(Boolean).at(-1) ?? url.hostname)
    : "";
  return [org, project.trim()].filter(Boolean).join(" / ");
}

/** The form's controls and their validators (the token is required only when adding; the page sets that). */
export function createConnectionForm() {
  const text = (
    ...validators: ((c: AbstractControl<string>) => ValidationErrors | null)[]
  ) => new FormControl("", { nonNullable: true, validators });
  return new FormGroup({
    providerKind: new FormControl<ProviderKind | null>(null, {
      validators: [Validators.required],
    }),
    serverUrl: text(required, validUrl),
    project: text(required),
    token: text(),
    name: text(),
  });
}

/** The create request. */
export function createRequest(values: FormValues) {
  return { ...baseRequest(values), token: values.token.trim() };
}

/** The update request; the token is sent only when typed. */
export function updateRequest(values: FormValues, saved: ConnectionResponse) {
  const token = values.token.trim();
  return {
    ...baseRequest(values),
    ...(token ? { token } : {}),
    version: saved.version,
  };
}

/** The raw form values: every text control a string, the provider unset until chosen. */
export type FormValues = Record<
  Exclude<FormField, FormField.Provider>,
  string
> & {
  providerKind: ProviderKind | null;
};

function baseRequest(values: FormValues) {
  const name = values.name.trim();
  if (values.providerKind === null) throw new Error("Provider not chosen");
  return {
    providerKind: values.providerKind,
    serverUrl: values.serverUrl.trim(),
    project: values.project.trim(),
    ...(name ? { name } : {}),
  };
}

type ConnectionForm = ReturnType<typeof createConnectionForm>;

/** Shows each server text at its control. */
export function setServerErrors(
  form: ConnectionForm,
  fields: Partial<Record<FormField, string>>,
): void {
  for (const name of FORM_FIELDS) {
    const text = fields[name];
    if (text === undefined) continue;
    const control = form.controls[name];
    control.setErrors({ server: text });
    control.markAsTouched();
  }
}

/** Clears server errors so a retry re-validates client rules and submits. */
export function clearServerErrors(form: ConnectionForm): void {
  for (const name of FORM_FIELDS) {
    const control = form.controls[name];
    if (control.hasError("server")) {
      const rest = { ...control.errors };
      delete rest["server"];
      control.setErrors(Object.keys(rest).length > 0 ? rest : null);
      control.updateValueAndValidity({ emitEvent: false });
    }
  }
}

/** Fills the form from a saved connection (the token stays empty). */
export function patchFromConnection(
  form: ConnectionForm,
  c: ConnectionResponse,
): void {
  form.patchValue({
    providerKind: c.providerKind,
    serverUrl: c.serverUrl,
    project: c.project,
    name: c.name,
  });
}
