import {
  HttpErrorResponse,
  type HttpInterceptorFn,
} from "@angular/common/http";
import { inject } from "@angular/core";
import { Router } from "@angular/router";
import { catchError, from, switchMap, throwError } from "rxjs";
import { AppError } from "../shared/util/app-error";

/** Every HTTP failure reaches callers as an AppError; a 401 (wrong launch token) sends the user to /restart. */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        void router.navigateByUrl("/restart").catch((cause: unknown) => {
          console.warn("Could not open the restart page", cause);
        });
      }
      return from(readBlobBody(error)).pipe(
        switchMap((e) => throwError(() => AppError.from(e))),
      );
    }),
  );
};

// A download asks for a Blob, so its error body arrives as a Blob too: read it to keep `code`.
async function readBlobBody(error: unknown): Promise<unknown> {
  if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob))
    return error;
  try {
    const problem: unknown = JSON.parse(await error.error.text());
    if (typeof problem !== "object" || problem === null) return error;
    return new HttpErrorResponse({
      error: problem,
      headers: error.headers,
      status: error.status,
      ...(error.url === null ? {} : { url: error.url }),
    });
  } catch {
    return error;
  }
}
