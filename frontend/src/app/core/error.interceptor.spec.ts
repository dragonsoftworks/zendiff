import {
  HttpErrorResponse,
  HttpHeaders,
  HttpRequest,
  type HttpEvent,
} from "@angular/common/http";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { firstValueFrom, throwError, type Observable } from "rxjs";
import { AppError } from "../shared/util/app-error";
import { errorInterceptor } from "./error.interceptor";

// TestBed only supplies the injector; the interceptor runs as a plain function with a fake `next`.
async function failWith(error: HttpErrorResponse): Promise<{
  caught: AppError;
  navigateByUrl: ReturnType<typeof vi.fn>;
}> {
  const navigateByUrl = vi.fn(() => Promise.resolve(true));
  TestBed.configureTestingModule({
    providers: [{ provide: Router, useValue: { navigateByUrl } }],
  });
  const next = (): Observable<HttpEvent<unknown>> => throwError(() => error);
  const failure = await TestBed.runInInjectionContext(() =>
    firstValueFrom(errorInterceptor(new HttpRequest("GET", "/api/x"), next)),
  ).catch((error: unknown) => error);
  if (!(failure instanceof AppError)) {
    throw new Error("expected the interceptor to fail with an AppError");
  }
  return { caught: failure, navigateByUrl };
}

describe("errorInterceptor", () => {
  it("sends a 401 (wrong launch token) to the restart page", async () => {
    const { caught, navigateByUrl } = await failWith(
      new HttpErrorResponse({ status: 401, error: {} }),
    );
    expect(caught.status).toBe(401);
    expect(navigateByUrl).toHaveBeenCalledWith("/restart");
  });

  it("turns an HTTP error into an AppError", async () => {
    const { caught, navigateByUrl } = await failWith(
      new HttpErrorResponse({
        status: 404,
        error: { code: "not_found", detail: "Missing" },
      }),
    );
    expect(caught).toBeInstanceOf(AppError);
    expect(caught.code).toBe("not_found");
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it("keeps the code of a Blob error body and reads Retry-After", async () => {
    const { caught } = await failWith(
      new HttpErrorResponse({
        status: 503,
        url: "/api/export",
        headers: new HttpHeaders({ "Retry-After": "30" }),
        error: new Blob([JSON.stringify({ code: "demo.throttled" })]),
      }),
    );
    expect(caught.code).toBe("demo.throttled");
    expect(caught.retryAfterSeconds).toBe(30);
  });

  it("falls back to http.<status> for a non-JSON Blob error body", async () => {
    const { caught } = await failWith(
      new HttpErrorResponse({
        status: 502,
        error: new Blob(["bad gateway"], { type: "text/plain" }),
      }),
    );
    expect(caught.status).toBe(502);
    expect(caught.code).toBe("http.502");
  });

  it("falls back to http.<status> when a Blob body is JSON but not a problem", async () => {
    const { caught } = await failWith(
      new HttpErrorResponse({
        status: 500,
        error: new Blob(["42"], { type: "application/json" }),
      }),
    );
    expect(caught.status).toBe(500);
    expect(caught.code).toBe("http.500");
  });
});
