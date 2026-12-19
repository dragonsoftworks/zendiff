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

  it("adds X-App-Token to API calls", () => {
    expect(sentBy("/api/settings/status")?.headers.get("X-App-Token")).toBe(
      "secret",
    );
  });

  it("never sends the token elsewhere", () => {
    expect(sentBy("https://example.com/x")?.headers.has("X-App-Token")).toBe(
      false,
    );
  });
});
