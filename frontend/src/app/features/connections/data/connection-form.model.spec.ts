import { AppError } from "../../../shared/util/app-error";
import {
  FormField,
  defaultName,
  placeFailure,
  tokenPageUrl,
} from "./connection-form.model";

const err = (
  code: string,
  status = 422,
  fields = {},
  retryAfterSeconds?: number,
) => new AppError(status, code, "msg", fields, retryAfterSeconds);
const url = "https://tfs.example.com/tfs/DefaultCollection";

describe("placeFailure", () => {
  it("puts the error codes at their fields", () => {
    expect(
      placeFailure(err("connections.unauthorized", 403), url, "P").fields,
    ).toEqual({
      [FormField.Token]:
        "The token was rejected. It may be mistyped, expired or revoked.",
    });
    const scope = placeFailure(err("connections.forbidden", 403), url, "P");
    expect(scope.fields[FormField.Token]).toBe(
      "The token lacks Code (Read & Write).",
    );
    expect(scope.scopeLink).toBe(true);
    expect(
      placeFailure(err("connections.not-found", 404), url, " P ").fields,
    ).toEqual({ [FormField.Project]: 'No project "P" on this server.' });
    expect(
      placeFailure(err("connections.token-required"), url, "P").fields,
    ).toHaveProperty(FormField.Token);
    expect(
      placeFailure(err("connections.token-changed"), url, "P").fields,
    ).toEqual({
      [FormField.Token]:
        "Enter the token again when you change the server or provider.",
    });
    expect(
      placeFailure(err("connections.unknown-provider"), url, "P").fields,
    ).toHaveProperty(FormField.Provider);
  });
});

describe("placeFailure banners", () => {
  it("shows the 502s, 503 throttled and a conflict as a banner naming the host", () => {
    expect(
      placeFailure(err("connections.throttled", 503, {}, 45), url, "P"),
    ).toEqual({
      fields: {},
      banner: "tfs.example.com is rate limiting requests. Try again in 45 s.",
      scopeLink: false,
    });
    expect(placeFailure(err("connections.throttled", 503), url, "P")).toEqual({
      fields: {},
      banner: "tfs.example.com is rate limiting requests. Try again later.",
      scopeLink: false,
    });
    expect(placeFailure(err("connections.unavailable", 502), url, "P")).toEqual(
      {
        fields: {},
        banner:
          "Can't reach tfs.example.com. Check the URL, your network or proxy.",
        scopeLink: false,
      },
    );
    expect(
      placeFailure(err("connections.keychain-unavailable", 502), url, "P")
        .banner,
    ).toContain("keychain is unavailable");
    expect(placeFailure(err("edit.conflict", 409), url, "P").banner).toBe(
      "Changed by someone else, reload.",
    );
  });

  it("maps 400 field errors onto controls", () => {
    const failure = placeFailure(
      err("validation", 400, { serverUrl: ["bad url"] }),
      url,
      "P",
    );
    expect(failure.fields).toEqual({ [FormField.ServerUrl]: "bad url" });
    expect(failure.banner).toBeUndefined();
  });
});

describe("form helpers", () => {
  it("builds the token page from a valid URL only", () => {
    expect(tokenPageUrl("https://dev.azure.com/contoso/")).toBe(
      "https://dev.azure.com/contoso/_usersSettings/tokens",
    );
    expect(tokenPageUrl("not a url")).toBeUndefined();
    expect(tokenPageUrl("")).toBeUndefined();
  });

  it("derives the default name from org and project", () => {
    expect(defaultName("https://dev.azure.com/contoso", "Platform")).toBe(
      "contoso / Platform",
    );
    expect(defaultName("", "Platform")).toBe("Platform");
  });
});
