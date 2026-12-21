import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { ErrorHandler } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { throwError } from "rxjs";
import { provideApi } from "../../api";
import {
  APP_VERSION,
  CLIENT_ERROR_REPORTER,
  ClientErrorHandler,
  provideClientErrorHandler,
  MAX_REPORTS_PER_MINUTE,
  REPORT_WINDOW_MS,
  type ClientErrorReport,
} from "./client-error.handler";

function setup(
  reporter: (report: ClientErrorReport) => unknown,
  url = "/items/42?token=secret#section",
): ClientErrorHandler {
  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: { url } },
      { provide: CLIENT_ERROR_REPORTER, useValue: reporter },
      { provide: APP_VERSION, useValue: "1.2.3" },
    ],
  });
  return TestBed.inject(ClientErrorHandler);
}

/** Fake clock and a silent console for every handler test. */
function useFakeClock(): void {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
}

describe("ClientErrorHandler", () => {
  useFakeClock();

  it("reports message, stack, route without query or hash, and app version", () => {
    const reports: ClientErrorReport[] = [];
    const handler = setup((r) => reports.push(r));

    handler.handleError(new Error("boom"));

    expect(reports).toHaveLength(1);
    expect(reports[0]?.message).toBe("boom");
    expect(reports[0]?.stack).toContain("boom");
    expect(reports[0]?.route).toBe("/items/42");
    expect(reports[0]?.appVersion).toBe("1.2.3");
  });

  it("does not serialize arbitrary thrown objects that might hold form values or tokens", () => {
    const reports: ClientErrorReport[] = [];
    const handler = setup((r) => reports.push(r));

    handler.handleError({ password: "secret", token: "abc" });

    expect(reports[0]?.message).toBe("Non-error thrown");
    expect(reports[0]?.stack).toBeNull();
  });

  it("rate-limits reports to MAX_REPORTS_PER_MINUTE and resumes after REPORT_WINDOW_MS", () => {
    const reports: ClientErrorReport[] = [];
    const handler = setup((r) => reports.push(r));

    for (let i = 0; i < MAX_REPORTS_PER_MINUTE + 3; i++) {
      handler.handleError(new Error(`err-${i}`));
    }
    expect(reports).toHaveLength(MAX_REPORTS_PER_MINUTE);

    vi.advanceTimersByTime(REPORT_WINDOW_MS + 1);
    handler.handleError(new Error("after-window"));
    expect(reports).toHaveLength(MAX_REPORTS_PER_MINUTE + 1);
  });
});

describe("ClientErrorHandler reporting", () => {
  useFakeClock();

  it("swallows synchronous and observable reporter failures", () => {
    const syncHandler = setup(() => {
      throw new Error("network down");
    });
    expect(() => syncHandler.handleError(new Error("boom"))).not.toThrow();

    TestBed.resetTestingModule();
    const rxHandler = setup(() => throwError(() => new Error("503")));
    expect(() => rxHandler.handleError(new Error("boom"))).not.toThrow();
  });

  it("sends reports to POST /api/client-errors by default", () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { url: "/a?x=1" } },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApi(""),
        provideClientErrorHandler(),
      ],
    });
    TestBed.inject(ErrorHandler).handleError(new Error("boom"));

    const request = TestBed.inject(HttpTestingController).expectOne(
      "/api/client-errors",
    );
    expect(request.request.method).toBe("POST");
    expect(request.request.body).toMatchObject({
      message: "boom",
      route: "/a",
      appVersion: "dev",
    });
    request.flush(null, { status: 204, statusText: "No Content" });
  });
});
