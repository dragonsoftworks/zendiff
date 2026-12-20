import type { AppError } from "../../../shared/util/app-error";
import { errorText } from "../../../shared/util/error-text";
import {
  FORM_FIELDS,
  FormField,
  parseServerUrl,
} from "./connection-form.model";

/** Where a failed test or save lands: texts at fields, or one banner above the actions. */
export interface FormFailure {
  fields: Partial<Record<FormField, string>>;
  banner?: string;
  /** The token error offers the `Create token` link. */
  scopeLink: boolean;
}

/** Puts a failed request where the spec says (UI.md §7, Test before save). */
export function placeFailure(
  error: AppError,
  serverUrl: string,
  project: string,
  guideScopes?: readonly string[],
): FormFailure {
  const host = parseServerUrl(serverUrl)?.host ?? serverUrl.trim();
  switch (error.code) {
    case "connections.unauthorized":
    case "connections.token-required":
    case "connections.token-changed":
      return field(FormField.Token, errorText(error.code, error.message));
    case "connections.forbidden":
      return forbiddenFailure(error, guideScopes);
    case "connections.not-found":
      return field(
        FormField.Project,
        $localize`:@@connections.form.error.project-not-found:No project "${project.trim()}:project:" on this server.`,
      );
    case "connections.unknown-provider":
      return field(
        FormField.Provider,
        $localize`:@@connections.form.error.unknown-provider:Choose a provider.`,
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
      return banner(errorText(error.code, error.message));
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

function forbiddenFailure(
  error: AppError,
  guideScopes: readonly string[] | undefined,
): FormFailure {
  const text = errorText(
    "connections.forbidden",
    error.message,
    error.requiredScopes ?? guideScopes,
  );
  return { ...field(FormField.Token, text), scopeLink: true };
}

function field(name: FormField, text: string): FormFailure {
  return { fields: { [name]: text }, scopeLink: false };
}

function banner(text: string): FormFailure {
  return { fields: {}, banner: text, scopeLink: false };
}
