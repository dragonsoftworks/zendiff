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
    const error = AppError.from(new HttpErrorResponse({ status: 0 }));
    expect(error.code).toBe("network.unreachable");
    expect(error.message).toBe("Can't reach the local backend.");
  });
});

describe("AppError.from malformed field errors", () => {
  it("ignores malformed field errors", () => {
    const body = {
      code: "validation",
      errors: [
        null,
        { field: "name", code: "x", message: 123 },
        { field: "name", message: "missing code" },
        { field: "name", code: "x.ok", message: "valid" },
      ],
    };
    const error = AppError.from(
      new HttpErrorResponse({ status: 400, error: body }),
    );
    expect(error.fieldErrors).toEqual({ name: ["valid"] });
    expect(
      AppError.from(
        new HttpErrorResponse({
          status: 400,
          error: { code: "validation", errors: "bad" },
        }),
      ).fieldErrors,
    ).toEqual({});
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

describe("AppError.from forbidden details", () => {
  it("reads requiredScopes and validated http(s) tokenPageUrl from a 403 problem", () => {
    const error = AppError.from(
      new HttpErrorResponse({
        status: 403,
        error: {
          code: "review.forbidden",
          detail: "The token lacks a scope",
          requiredScopes: ["Code (Read & Write)", " ", 42],
          tokenPageUrl: "https://dev.azure.com/acme/_usersSettings/tokens",
        },
      }),
    );
    expect(error.requiredScopes).toEqual(["Code (Read & Write)"]);
    expect(error.tokenPageUrl).toBe(
      "https://dev.azure.com/acme/_usersSettings/tokens",
    );
  });

  it("drops unsafe or invalid tokenPageUrl values", () => {
    for (const url of ["javascript:alert(1)", "not a url", "ftp://example"]) {
      const error = AppError.from(
        new HttpErrorResponse({
          status: 403,
          error: {
            code: "connections.forbidden",
            detail: "Missing scope",
            tokenPageUrl: url,
          },
        }),
      );
      expect(error.tokenPageUrl).toBeUndefined();
    }
    const direct = new AppError(403, "review.forbidden", "Missing", {}, 0, {
      requiredScopes: ["repo"],
      tokenPageUrl: "javascript:void(0)",
    });
    expect(direct.requiredScopes).toEqual(["repo"]);
    expect(direct.tokenPageUrl).toBeUndefined();
  });
});
