import { errorText } from "./error-text";

describe("errorText", () => {
  it("uses the translated text for a known code", () => {
    expect(errorText("edit.conflict", "Conflict.")).toBe(
      "Someone else changed this. Reload to see it.",
    );
  });

  it("translates a field validation code", () => {
    expect(errorText("validation.not-blank", "must not be blank")).toBe(
      "This field is required.",
    );
  });

  it("translates network unreachable", () => {
    expect(errorText("network.unreachable", "Unknown")).toBe(
      "Can't reach the local backend.",
    );
  });

  it("translates not-null validation code", () => {
    expect(errorText("validation.not-null", "must not be null")).toBe(
      "This field is required.",
    );
  });

  it("translates pattern validation code", () => {
    expect(
      errorText("validation.pattern", 'must match "(?i)https://\\S+"'),
    ).toBe("The format is not allowed.");
  });

  it("translates size validation code", () => {
    expect(errorText("validation.size", "bad size")).toBe(
      "The length is not allowed.",
    );
  });

  it("translates review error codes", () => {
    expect(errorText("review.forbidden", "x")).toBe(
      "The token lacks permission to read pull requests.",
    );
    expect(errorText("review.item-not-found", "x")).toBe(
      "This pull request, thread or file no longer exists.",
    );
    expect(errorText("review.not-found", "x")).toBe(
      "No active connection or project was found.",
    );
    expect(errorText("review.throttled", "x")).toBe(
      "The provider is rate limiting requests.",
    );
    expect(errorText("review.unauthorized", "x")).toBe(
      "The token was rejected. It may have expired or been revoked.",
    );
    expect(errorText("review.unavailable", "x")).toBe(
      "Can't reach the provider right now.",
    );
  });
});

describe("errorText connections", () => {
  it("translates connections error codes", () => {
    expect(errorText("connections.unauthorized", "x")).toBe(
      "The token was rejected. It may be mistyped, expired or revoked.",
    );
    expect(errorText("connections.forbidden", "x")).toBe(
      "The token lacks the required permission scope.",
    );
    expect(errorText("connections.token-required", "x")).toBe(
      "Enter the token.",
    );
    expect(errorText("connections.token-changed", "x")).toBe(
      "Enter the token again when you change the server or provider.",
    );
    expect(errorText("connections.unknown-provider", "x")).toBe(
      "Choose a supported provider.",
    );
    expect(errorText("connections.not-found", "x")).toBe(
      "The connection or project was not found.",
    );
    expect(errorText("connections.throttled", "x")).toBe(
      "The provider is rate limiting requests.",
    );
    expect(errorText("connections.unavailable", "x")).toBe(
      "Can't reach the server right now.",
    );
    expect(errorText("connections.keychain-unavailable", "x")).toBe(
      "The system keychain is unavailable, and ZenDiff stores tokens only there.",
    );
  });

  it("names required scopes for forbidden error codes when provided", () => {
    expect(errorText("review.forbidden", "x", ["Code (Read & Write)"])).toBe(
      "The token lacks Code (Read & Write).",
    );
    expect(errorText("connections.forbidden", "x", ["repo", "read:user"])).toBe(
      "The token lacks repo, read:user.",
    );
    expect(errorText("review.forbidden", "x", [])).toBe(
      "The token lacks permission to read pull requests.",
    );
  });

  it("falls back to the backend message for an unknown code", () => {
    expect(errorText("x.failed", "Failed.")).toBe("Failed.");
  });
});
