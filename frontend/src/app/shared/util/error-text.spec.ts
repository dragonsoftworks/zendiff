import { errorText } from "./error-text";

describe("errorText", () => {
  it("uses the translated text for a known code", () => {
    expect(errorText("edit.conflict", "Conflict.")).toBe(
      "Changed by someone else, reload.",
    );
  });

  it("translates a field validation code", () => {
    expect(errorText("validation.not-blank", "must not be blank")).toBe(
      "This field is required.",
    );
  });

  it("falls back to the backend message for an unknown code", () => {
    expect(errorText("x.failed", "Failed.")).toBe("Failed.");
  });
});
