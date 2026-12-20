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

/** A valid http(s) URL, or undefined. */
export function parseServerUrl(value: string): URL | undefined {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:"
      ? url
      : undefined;
  } catch {
    return undefined;
  }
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
