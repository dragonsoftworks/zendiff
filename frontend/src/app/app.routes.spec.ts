import {
  HttpErrorResponse,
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
import { filter, firstValueFrom, of, throwError } from "rxjs";
import { routes } from "./app.routes";
import { element, found } from "./shared/util/dom.testing";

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
                  kind: "azure-devops",
                  displayName: "Azure DevOps",
                  capabilities: {
                    credentialKinds: ["PERSONAL_ACCESS_TOKEN"],
                    decisionOptions: ["APPROVE"],
                    markdownFlavor: "COMMONMARK",
                    multiLineAnchor: false,
                    reactions: false,
                    reviewerFilter: false,
                    stagedReviews: false,
                    suggestions: false,
                    threadStatus: true,
                  },
                  guide: {
                    requiredScopes: ["Code (Read & Write)"],
                    serverUrlExamples: ["https://dev.azure.com/your-org"],
                    tokenPageUrlTemplate: "{serverUrl}/_usersSettings/tokens",
                  },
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
        return throwError(
          () => new HttpErrorResponse({ status: 404, url: req.url }),
        );
      },
    ]),
  );
}

const sampleConnection = {
  id: "c1",
  name: "Acme / Core",
  providerKind: "azure-devops",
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
    found(
      element(harness.routeNativeElement),
      "button.add",
      HTMLButtonElement,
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

  it("redirects /welcome to /inbox when at least one connection exists", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        fakeApi([sampleConnection]),
      ],
    });
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl("/welcome");
    expect(router.url).toBe("/inbox");
  });

  it("redirects / to /inbox when at least one connection exists", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        fakeApi([sampleConnection]),
      ],
    });
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl("/");
    expect(router.url).toBe("/inbox");
    expect(harness.routeNativeElement?.tagName.toLowerCase()).toBe(
      "app-inbox-page",
    );
  });
});

describe("app routes review detail", () => {
  it("resolves /review/:repositoryId/:id to ReviewPage under the connection guard", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        fakeApi([sampleConnection]),
      ],
    });
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl("/review/repo-1/42");
    expect(router.url).toBe("/review/repo-1/42");
    expect(harness.routeNativeElement?.tagName.toLowerCase()).toBe(
      "app-review-page",
    );
  });

  it("redirects /review/:repositoryId/:id to /welcome with zero connections", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        fakeApi([]),
      ],
    });
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl("/review/repo-1/42");
    expect(router.url).toBe("/welcome");
  });
});

describe("app routes legacy inbox link", () => {
  it("redirects /review to /inbox and keeps /review/r/1 on the review page", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        fakeApi([sampleConnection]),
      ],
    });
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl("/review");
    expect(router.url).toBe("/inbox");
    await harness.navigateByUrl("/review/r/1");
    expect(router.url).toBe("/review/r/1");
    expect(harness.routeNativeElement?.tagName.toLowerCase()).toBe(
      "app-review-page",
    );
  });
});
