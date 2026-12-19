import { HttpErrorResponse } from "@angular/common/http";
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

  it("falls back to http.<status> without a problem body", () => {
    expect(
      AppError.from(
        new HttpErrorResponse({ status: 502, error: "bad gateway" }),
      ).code,
    ).toBe("http.502");
  });
});
