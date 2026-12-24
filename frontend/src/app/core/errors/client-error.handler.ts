import {
  ErrorHandler,
  Injectable,
  InjectionToken,
  inject,
  makeEnvironmentProviders,
  type EnvironmentProviders,
} from "@angular/core";
import { Router } from "@angular/router";
import { firstValueFrom, isObservable, type Observable } from "rxjs";
import { ClientErrorsService } from "../../api";
import { CLOCK } from "../clock";

/** Bounded payload sent to POST /api/client-errors through the generated client. */
export interface ClientErrorReport {
  readonly message: string;
  readonly stack: string | null;
  readonly route: string;
  readonly appVersion: string;
}

/** Sends a sanitized error report via the app's generated API client (POST /api/client-errors). */
export type ClientErrorReporter = (
  report: ClientErrorReport,
) => void | Promise<unknown> | Observable<unknown>;

/** Provided by provideClientErrorHandler() through the generated ClientErrorsService; tests override it. */
export const CLIENT_ERROR_REPORTER = new InjectionToken<ClientErrorReporter>(
  "CLIENT_ERROR_REPORTER",
);

/** Application version included in client error reports; override in app.config.ts. */
export const APP_VERSION = new InjectionToken<string>("APP_VERSION");

export const MAX_REPORTS_PER_MINUTE = 5;
export const REPORT_WINDOW_MS = 60_000;
const MAX_MESSAGE_LENGTH = 500;
const MAX_STACK_LENGTH = 4_000;
const MAX_ROUTE_LENGTH = 200;

function stripQueryAndHash(url: string): string {
  const cut = url.search(/[?#]/);
  const path = cut === -1 ? url : url.slice(0, cut);
  return path.slice(0, MAX_ROUTE_LENGTH);
}

function sanitizeError(error: unknown): {
  readonly message: string;
  readonly stack: string | null;
} {
  if (error instanceof Error) {
    return {
      message: (error.message || error.name || "Error").slice(
        0,
        MAX_MESSAGE_LENGTH,
      ),
      stack: error.stack ? error.stack.slice(0, MAX_STACK_LENGTH) : null,
    };
  }
  return {
    message: "Non-error thrown",
    stack: null,
  };
}

/**
 * The single Angular ErrorHandler for the app. With provideBrowserGlobalErrorListeners(),
 * Angular forwards uncaught browser errors and unhandled promise rejections here too.
 * Sends at most MAX_REPORTS_PER_MINUTE reports per page load; never attaches form values or tokens.
 */
@Injectable({ providedIn: "root" })
export class ClientErrorHandler implements ErrorHandler {
  readonly #router = inject(Router, { optional: true });
  readonly #reporter = inject(CLIENT_ERROR_REPORTER, { optional: true });
  readonly #appVersion = inject(APP_VERSION, { optional: true }) ?? "dev";
  readonly #clock = inject(CLOCK);
  readonly #timestamps: number[] = [];
  #reporting = false;

  handleError(error: unknown): void {
    console.error(error);
    if (!this.#reporter || this.#reporting) return;
    if (!this.#allowReport(this.#clock.now())) return;
    const { message, stack } = sanitizeError(error);
    const report: ClientErrorReport = {
      message,
      stack,
      route: this.#currentRoute(),
      appVersion: this.#appVersion,
    };
    this.#send(this.#reporter, report);
  }

  #currentRoute(): string {
    try {
      return stripQueryAndHash(this.#router?.url ?? "");
    } catch {
      return "";
    }
  }

  #allowReport(now: number): boolean {
    const cutoff = now - REPORT_WINDOW_MS;
    while (this.#timestamps.length > 0 && (this.#timestamps[0] ?? 0) <= cutoff)
      this.#timestamps.shift();
    if (this.#timestamps.length >= MAX_REPORTS_PER_MINUTE) return false;
    this.#timestamps.push(now);
    return true;
  }

  #send(reporter: ClientErrorReporter, report: ClientErrorReport): void {
    this.#reporting = true;
    try {
      const result = reporter(report);
      if (isObservable(result)) {
        void firstValueFrom(result).catch(() => undefined);
      } else if (result instanceof Promise) {
        void result.catch(() => undefined);
      }
    } catch {
      // Never throw from the error handler itself.
    } finally {
      this.#reporting = false;
    }
  }
}

/** Registers the single core ErrorHandler and its reporter (POST /api/client-errors). Call from app.config.ts. */
export function provideClientErrorHandler(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: ErrorHandler, useClass: ClientErrorHandler },
    {
      provide: CLIENT_ERROR_REPORTER,
      useFactory: (): ClientErrorReporter => {
        const api = inject(ClientErrorsService);
        return (report) =>
          api.clientErrorsReport({
            message: report.message,
            route: report.route,
            appVersion: report.appVersion,
            ...(report.stack === null ? {} : { stack: report.stack }),
          });
      },
    },
  ]);
}
