import { HttpErrorResponse } from "@angular/common/http";
import { errorText } from "./error-text";

export interface FieldError {
  field: string;
  code: string;
  message: string;
}

/** The one error shape the UI sees, built from the backend ProblemDetail. */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: Record<string, string[]>;
  /** From the Retry-After header (seconds), on a throttled 503. */
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors: Record<string, string[]> = {},
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    if (retryAfterSeconds !== undefined)
      this.retryAfterSeconds = retryAfterSeconds;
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
      errorText("network.unreachable", "The local backend is not reachable."),
    );
  if (isProblem(body)) {
    return new AppError(
      error.status,
      body.code ?? `http.${error.status}`,
      body.detail ?? body.title ?? error.message,
      groupByField(body.errors ?? []),
      retryAfter(error),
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

function retryAfter(error: HttpErrorResponse): number | undefined {
  const raw = error.headers.get("Retry-After")?.trim();
  if (!raw) return undefined;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

interface Problem {
  code?: string;
  title?: string;
  detail?: string;
  errors?: FieldError[];
}

function groupByField(errors: FieldError[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const { field, code, message } of errors)
    (out[field] ??= []).push(errorText(code, message));
  return out;
}

function isProblem(body: unknown): body is Problem {
  return (
    typeof body === "object" &&
    body !== null &&
    ("code" in body || "title" in body)
  );
}
