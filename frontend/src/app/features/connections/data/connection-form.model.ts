import type { AbstractControl, ValidationErrors } from "@angular/forms";
import { FormControl, FormGroup, Validators } from "@angular/forms";
import type { ProviderKind } from "../../../api/model/providerKind";
import type { ConnectionResponse } from "./connections.facade";
import type { AppError } from "../../../shared/util/app-error";
import { errorText } from "../../../shared/util/error-text";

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

/** Where a failed test or save lands: texts at fields, or one banner above the actions. */
export interface FormFailure {
  fields: Partial<Record<FormField, string>>;
  banner?: string;
  /** The token error offers the `Create token` link. */
  scopeLink: boolean;
}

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
        return $localize`:@@connections.form.error.url-required:Enter the server URL`;
      case FormField.Project:
        return $localize`:@@connections.form.error.project-required:Enter the project`;
      case FormField.Token:
        return $localize`:@@connections.form.error.token-required:Enter the token`;
      case FormField.Provider:
      case FormField.Name:
        return $localize`:@@connections.form.error.required:Enter a value`;
    }
  }
  if (errors["url"])
    return $localize`:@@connections.form.error.url-invalid:Enter a full URL starting with https://`;
  return "";
}

/** The provider's token page, built from the server URL; undefined until the URL is valid. */
export function tokenPageUrl(serverUrl: string): string | undefined {
  const url = parseServerUrl(serverUrl);
  if (!url) return undefined;
  const base = `${url.origin}${url.pathname}`.replace(/\/+$/, "");
  return `${base}/_usersSettings/tokens`;
}

/** The name shown when the Name field is left empty: `{org} / {project}`. */
export function defaultName(serverUrl: string, project: string): string {
  const url = parseServerUrl(serverUrl);
  const org = url
    ? (url.pathname.split("/").filter(Boolean).at(-1) ?? url.hostname)
    : "";
  return [org, project.trim()].filter(Boolean).join(" / ");
}

/** Puts a failed request where the spec says (UI.md §7, Test before save). */
export function placeFailure(
  error: AppError,
  serverUrl: string,
  project: string,
): FormFailure {
  const host = parseServerUrl(serverUrl)?.host ?? serverUrl.trim();
  switch (error.code) {
    case "connections.unauthorized":
      return field(
        FormField.Token,
        $localize`:@@connections.form.error.token-rejected:The token was rejected. It may be mistyped, expired or revoked.`,
      );
    case "connections.forbidden":
      return {
        ...field(
          FormField.Token,
          $localize`:@@connections.form.error.token-scope:The token lacks Code (Read & Write).`,
        ),
        scopeLink: true,
      };
    case "connections.token-required":
      return field(
        FormField.Token,
        $localize`:@@connections.form.error.token-required:Enter the token`,
      );
    case "connections.token-changed":
      return field(
        FormField.Token,
        $localize`:@@connections.form.error.token-changed:Enter the token again when you change the server or provider.`,
      );
    case "connections.not-found":
      return field(
        FormField.Project,
        $localize`:@@connections.form.error.project-not-found:No project "${project.trim()}:project:" on this server.`,
      );
    case "connections.unknown-provider":
      return field(
        FormField.Provider,
        $localize`:@@connections.form.error.unknown-provider:Choose a provider`,
      );
    case "connections.throttled":
      return banner(
        error.retryAfterSeconds === undefined
          ? $localize`:@@connections.form.error.throttled:${host}:host: is rate limiting requests. Try again later.`
          : $localize`:@@connections.form.error.throttled.retry:${host}:host: is rate limiting requests. Try again in ${error.retryAfterSeconds}:seconds: s.`,
      );
    case "connections.unavailable":
      return banner(
        $localize`:@@connections.form.error.unavailable:Can't reach ${host}:host:. Check the URL, your network or proxy.`,
      );
    case "connections.keychain-unavailable":
      return banner(
        $localize`:@@connections.form.error.keychain:The system keychain is unavailable, and ZenDiff stores tokens only there.`,
      );
    default:
      return fromFieldErrors(error);
  }
}

// A 400 puts each message at its control; anything else (409 edit.conflict, unknown codes) is a banner.
function fromFieldErrors(error: AppError): FormFailure {
  const fields: Partial<Record<FormField, string>> = {};
  for (const name of FORM_FIELDS) {
    const text = error.fieldErrors[name]?.[0];
    if (text !== undefined) fields[name] = text;
  }
  if (Object.keys(fields).length > 0) return { fields, scopeLink: false };
  return banner(errorText(error.code, error.message));
}

function field(name: FormField, text: string): FormFailure {
  return { fields: { [name]: text }, scopeLink: false };
}

function banner(text: string): FormFailure {
  return { fields: {}, banner: text, scopeLink: false };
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
  for (const [name, text] of Object.entries(fields)) {
    const control = form.controls[name as FormField];
    control.setErrors({ server: text });
    control.markAsTouched();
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
