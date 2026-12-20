import {
  HttpResponse,
  provideHttpClient,
  withInterceptors,
} from "@angular/common/http";
import { TestBed } from "@angular/core/testing";
import {
  NavigationEnd,
  Router,
  provideRouter,
  withComponentInputBinding,
} from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { filter, firstValueFrom, of } from "rxjs";
import { routes } from "./app.routes";

function fakeApi(connections: unknown[]) {
  return provideHttpClient(
    withInterceptors([
      (req) => {
        if (req.url.endsWith("/api/connections/providers")) {
          return of(
            new HttpResponse({
              status: 200,
              body: [
                {
                  kind: "azure_devops",
                  displayName: "Azure DevOps",
                  credentialKinds: ["PERSONAL_ACCESS_TOKEN"],
                },
              ],
            }),
          );
        }
        if (req.url.endsWith("/api/connections")) {
          return of(new HttpResponse({ status: 200, body: connections }));
        }
        if (req.url.endsWith("/api/review/pull-requests")) {
          return of(new HttpResponse({ status: 200, body: [] }));
        }
        return of(new HttpResponse({ status: 404, body: {} }));
      },
    ]),
  );
}

const sampleConnection = {
  id: "c1",
  name: "Acme / Core",
  providerKind: "azure_devops",
  serverUrl: "https://dev.azure.com/acme",
  project: "Core",
  secretSet: true,
  active: true,
  version: 1,
};

beforeAll(async () => {
  await Promise.all([
    import("./features/connections/welcome.routes"),
    import("./features/connections/connections.routes"),
    import("./features/review/review.routes"),
  ]);
}, 30_000);

describe("app routes first-run onboarding", () => {
  it("redirects / and /connections to /welcome with zero connections and lets Welcome open the form", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        fakeApi([]),
      ],
    });
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl("/");
    expect(router.url).toBe("/welcome");
    expect(
      harness.routeNativeElement?.querySelector("button.add"),
    ).not.toBeNull();

    const formLoaded = firstValueFrom(
      router.events.pipe(filter((e) => e instanceof NavigationEnd)),
    );
    (
      harness.routeNativeElement?.querySelector(
        "button.add",
      ) as HTMLButtonElement
    ).click();
    await formLoaded;
    harness.detectChanges();
    expect(router.url).toBe("/connections/new");
    expect(harness.routeNativeElement?.querySelector("h1")?.textContent).toBe(
      "Add connection",
    );

    await harness.navigateByUrl("/connections");
    expect(router.url).toBe("/welcome");
  });

  it("redirects /welcome to /review when at least one connection exists", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        fakeApi([sampleConnection]),
      ],
    });
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl("/welcome");
    expect(router.url).toBe("/review");
  });
});
