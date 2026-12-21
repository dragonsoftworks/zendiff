import { HttpErrorResponse } from "@angular/common/http";
import { errorText } from "./error-text";

export interface FieldError {
  field: string;
  code: string;
  message: string;
}

export interface AppErrorDetails {
  readonly requiredScopes?: readonly string[] | undefined;
  readonly tokenPageUrl?: string | undefined;
}

/** The one error shape the UI sees, built from the backend ProblemDetail. */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: Record<string, string[]>;
  /** From the Retry-After header (seconds), on a throttled 503. */
  readonly retryAfterSeconds?: number;
  /** Required token scopes from a 403 forbidden ProblemDetail, when sent. */
  readonly requiredScopes?: readonly string[];
  /** Validated http(s) token creation URL from a 403 forbidden ProblemDetail, when sent. */
  readonly tokenPageUrl?: string;

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors: Record<string, string[]> = {},
    retryAfterSeconds?: number,
    details?: AppErrorDetails,
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    if (retryAfterSeconds !== undefined)
      this.retryAfterSeconds = retryAfterSeconds;
    const scopes = cleanScopes(details?.requiredScopes);
    if (scopes !== undefined) this.requiredScopes = scopes;
    const tokenUrl = safeHttpUrl(details?.tokenPageUrl);
    if (tokenUrl !== undefined) this.tokenPageUrl = tokenUrl;
  }

  static from(error: unknown): AppError {
    if (error instanceof AppError) return error;
    if (error instanceof HttpErrorResponse) return fromHttp(error);
    return new AppError(
      0,
      "client.unexpected",
      error instanceof Error ? error.message : String(error),
    );
  }
}

function fromHttp(error: HttpErrorResponse): AppError {
  const body: unknown = error.error;
  if (error.status === 0)
    return new AppError(
      0,
      "network.unreachable",
      errorText("network.unreachable", ""),
    );
  if (isProblem(body)) {
    return new AppError(
      error.status,
      body.code ?? `http.${error.status}`,
      body.detail ?? body.title ?? error.message,
      groupByField(body.errors),
      retryAfter(error),
      {
        requiredScopes: Array.isArray(body.requiredScopes)
          ? body.requiredScopes
          : undefined,
        tokenPageUrl:
          typeof body.tokenPageUrl === "string" ? body.tokenPageUrl : undefined,
      },
    );
  }
  return new AppError(
    error.status,
    `http.${error.status}`,
    error.message,
    {},
    retryAfter(error),
  );
}

function cleanScopes(
  raw: readonly unknown[] | undefined,
): readonly string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const scopes = raw.filter(
    (s): s is string => typeof s === "string" && s.trim().length > 0,
  );
  return scopes.length > 0 ? scopes : undefined;
}

/** Returns `url` only when it parses as an `http:` or `https:` URL. */
export function safeHttpUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

function retryAfter(error: HttpErrorResponse): number | undefined {
  // An empty header would read as 0 seconds: only a non-empty value counts.
  const raw = error.headers.get("Retry-After")?.trim();
  if (!raw) return undefined;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

interface Problem {
  code?: string;
  title?: string;
  detail?: string;
  errors?: unknown;
  requiredScopes?: unknown;
  tokenPageUrl?: unknown;
}

function isFieldError(entry: unknown): entry is FieldError {
  return (
    typeof entry === "object" &&
    entry !== null &&
    "field" in entry &&
    typeof entry.field === "string" &&
    "code" in entry &&
    typeof entry.code === "string" &&
    "message" in entry &&
    typeof entry.message === "string"
  );
}

function groupByField(errors: unknown): Record<string, string[]> {
  if (!Array.isArray(errors)) return {};
  const out: Record<string, string[]> = {};
  for (const entry of errors) {
    if (!isFieldError(entry)) continue;
    (out[entry.field] ??= []).push(errorText(entry.code, entry.message));
  }
  return out;
}

function isProblem(body: unknown): body is Problem {
  return (
    typeof body === "object" &&
    body !== null &&
    ("code" in body || "title" in body)
  );
}
