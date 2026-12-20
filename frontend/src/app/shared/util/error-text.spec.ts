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

  it("translates network unreachable", () => {
    expect(errorText("network.unreachable", "Unknown")).toBe(
      "The local backend is not reachable.",
    );
  });

  it("translates not-null validation code", () => {
    expect(errorText("validation.not-null", "must not be null")).toBe(
      "This field is required.",
    );
  });

  it("translates size validation code", () => {
    expect(errorText("validation.size", "bad size")).toBe(
      "The length is not allowed.",
    );
  });

  it("falls back to the backend message for an unknown code", () => {
    expect(errorText("x.failed", "Failed.")).toBe("Failed.");
  });
});
