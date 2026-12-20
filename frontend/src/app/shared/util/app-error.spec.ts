import { HttpErrorResponse, HttpHeaders } from "@angular/common/http";
import { AppError } from "./app-error";

describe("AppError.from", () => {
  it("reads code, detail and errors from a ProblemDetail body", () => {
    const body = {
      code: "validation",
      detail: "Invalid input",
      errors: [{ field: "key", code: "x.other", message: "required" }],
    };
    const error = AppError.from(
      new HttpErrorResponse({ status: 400, error: body }),
    );
    expect(error.status).toBe(400);
    expect(error.code).toBe("validation");
    expect(error.message).toBe("Invalid input");
    expect(error.fieldErrors).toEqual({ key: ["required"] });
  });

  it("localizes field errors by code, message as fallback", () => {
    const body = {
      code: "validation",
      errors: [
        {
          field: "name",
          code: "validation.not-blank",
          message: "must not be blank",
        },
        { field: "name", code: "validation.odd", message: "odd" },
      ],
    };
    const error = AppError.from(
      new HttpErrorResponse({ status: 400, error: body }),
    );
    expect(error.fieldErrors).toEqual({
      name: ["This field is required.", "odd"],
    });
  });

  it("maps status 0 to network.unreachable", () => {
    expect(AppError.from(new HttpErrorResponse({ status: 0 })).code).toBe(
      "network.unreachable",
    );
  });
});

describe("AppError.from fallbacks", () => {
  it("falls back to http.<status> without a problem body", () => {
    expect(
      AppError.from(
        new HttpErrorResponse({ status: 502, error: "bad gateway" }),
      ).code,
    ).toBe("http.502");
  });

  it("returns an existing AppError unchanged", () => {
    const existing = new AppError(409, "edit.conflict", "Conflict");
    expect(AppError.from(existing)).toBe(existing);
  });

  it("maps non-HTTP errors to client.unexpected", () => {
    const fromError = AppError.from(new Error("boom"));
    expect(fromError.status).toBe(0);
    expect(fromError.code).toBe("client.unexpected");
    expect(fromError.message).toBe("boom");

    const fromValue = AppError.from("plain failure");
    expect(fromValue.code).toBe("client.unexpected");
    expect(fromValue.message).toBe("plain failure");
  });

  it("falls back to title when detail is omitted", () => {
    const error = AppError.from(
      new HttpErrorResponse({
        status: 503,
        error: { title: "Service Unavailable" },
      }),
    );
    expect(error.code).toBe("http.503");
    expect(error.message).toBe("Service Unavailable");
  });

  it("ignores a non-numeric, empty, whitespace or negative Retry-After header", () => {
    for (const value of ["not-a-number", "", "   ", "-5"]) {
      const error = AppError.from(
        new HttpErrorResponse({
          status: 503,
          headers: new HttpHeaders({ "Retry-After": value }),
          error: { code: "connections.throttled", detail: "Slow down" },
        }),
      );
      expect(error.retryAfterSeconds).toBeUndefined();
    }
    const valid = AppError.from(
      new HttpErrorResponse({
        status: 503,
        headers: new HttpHeaders({ "Retry-After": " 12 " }),
        error: { code: "connections.throttled", detail: "Slow down" },
      }),
    );
    expect(valid.retryAfterSeconds).toBe(12);
  });
});
