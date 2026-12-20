import { HttpRequest, type HttpEvent } from "@angular/common/http";
import { of, type Observable } from "rxjs";
import { launchTokenInterceptor } from "./launch-token.interceptor";

function sentBy(url: string) {
  let sent: HttpRequest<unknown> | undefined;
  const next = (req: HttpRequest<unknown>): Observable<HttpEvent<unknown>> => {
    sent = req;
    return of();
  };
  launchTokenInterceptor(new HttpRequest("GET", url), next).subscribe();
  return sent;
}

describe("launchTokenInterceptor", () => {
  beforeEach(() => {
    window.__APP_TOKEN__ = "secret";
  });

  afterEach(() => delete window.__APP_TOKEN__);

  it("adds X-App-Token to API calls including bare /api", () => {
    for (const url of [
      "/api",
      "/api/",
      "/api?foo=bar",
      "/api#section",
      "/api/connections/providers",
    ]) {
      expect(sentBy(url)?.headers.get("X-App-Token"), url).toBe("secret");
    }
  });

  it("never sends the token elsewhere", () => {
    for (const url of [
      "https://example.com/x",
      "https://example.com/api/x",
      "/apix",
      "/api-docs",
      "/assets/api/x",
    ]) {
      expect(sentBy(url)?.headers.has("X-App-Token"), url).toBe(false);
    }
  });

  it("omits X-App-Token when window.__APP_TOKEN__ is undefined", () => {
    delete window.__APP_TOKEN__;
    expect(
      sentBy("/api/connections/providers")?.headers.has("X-App-Token"),
    ).toBe(false);
  });
});
