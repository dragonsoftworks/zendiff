import { found, host } from "../../../shared/util/dom.testing";
import { ApplicationRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { Subject, of, throwError } from "rxjs";
import type { Observable } from "rxjs";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { FooterStatus } from "../../../core/shell/footer-status";
import { AppError } from "../../../shared/util/app-error";
import {
  PULL_REQUEST_SOURCE,
  PullRequestState,
  ReviewFacade,
} from "../data/review.facade";
import type { PullRequest } from "../data/review.facade";
import { InboxPage } from "./inbox.page";
import { stubScrollTo } from "./inbox.page.testing";

let restoreScrollTo: () => void;
beforeEach(() => {
  restoreScrollTo = stubScrollTo();
});
afterEach(() => {
  restoreScrollTo();
});

function pr(id: number): PullRequest {
  return {
    id,
    title: `Change ${id}`,
    draft: false,
    state: PullRequestState.OPEN,
    repositoryId: "r1",
    repo: "web",
    author: "Ann",
    target: "main",
    source: `fix/${id}`,
    comments: 0,
    reviewers: [],
    updatedAt: "2026-01-01T00:00:00Z",
    mine: id % 2 === 0,
    awaitingMyVote: false,
    url: `https://example.test/${id}`,
  };
}

const rejected = new AppError(403, "review.unauthorized", "rejected");

function setup(
  responses: Observable<PullRequest[]>[],
  opts?: {
    activeId?: string | undefined;
    activeName?: string;
    activeProviderName?: string;
    activeConnection?:
      { id: string; name: string; active: boolean } | undefined;
  },
): {
  fixture: ComponentFixture<InboxPage>;
  facade: ReviewFacade;
} {
  const queue = [...responses];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: PULL_REQUEST_SOURCE, useValue: () => queue.shift() },
      {
        provide: ConnectionSwitcher,
        useValue: {
          activeId: signal(opts && "activeId" in opts ? opts.activeId : "c1"),
          activeName: signal(opts?.activeName ?? "Acme"),
          activeProviderName: signal(
            opts && "activeProviderName" in opts
              ? opts.activeProviderName
              : "Azure DevOps",
          ),
          activeConnection: signal(
            opts && "activeConnection" in opts
              ? opts.activeConnection
              : { id: "c1", name: "Acme", active: true },
          ),
          revision: signal(0),
          loading: signal(false),
        },
      },
    ],
  });
  const facade = TestBed.inject(ReviewFacade);
  const fixture = TestBed.createComponent(InboxPage);
  fixture.detectChanges();
  return { fixture, facade };
}

function el(fixture: ComponentFixture<unknown>, selector: string) {
  fixture.detectChanges();
  return host(fixture).querySelector<HTMLElement>(selector);
}

describe("InboxPage loading states", () => {
  it("shows skeleton rows while the first load runs, then the rows", async () => {
    vi.useFakeTimers();
    try {
      const pending = new Subject<PullRequest[]>();
      const { fixture } = setup([pending]);
      expect(el(fixture, "dsw-row-skeleton .row")).not.toBeNull();
      pending.next([pr(1), pr(2)]);
      await vi.advanceTimersByTimeAsync(400);
      expect(el(fixture, "dsw-row-skeleton")).toBeNull();
      expect(el(fixture, "cdk-virtual-scroll-viewport")).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows scoped empty state with a Refresh button", () => {
    const { fixture, facade } = setup([of([])]);
    const refresh = vi.spyOn(facade, "refresh");
    const empty = el(fixture, ".empty");
    expect(empty?.textContent).toContain("No open pull requests in Acme");
    found(host(fixture), ".empty button", HTMLButtonElement).click();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("shows a filtered-empty state with Esc hint when search matches nothing", () => {
    const { fixture, facade } = setup([of([pr(1), pr(2)])]);
    facade.setText("zzz");
    expect(el(fixture, ".filtered-empty")?.textContent).toContain(
      'No matches for "zzz"',
    );
    expect(el(fixture, ".empty-hint")?.textContent).toContain("Esc");
    expect(el(fixture, "cdk-virtual-scroll-viewport")).toBeNull();
  });

  it("hides the listbox and shows a Retry button on initial load failure", () => {
    const { fixture, facade } = setup([
      throwError(() => new AppError(500, "network.unreachable", "x")),
    ]);
    const refresh = vi.spyOn(facade, "refresh");
    expect(el(fixture, ".banner")?.textContent).toContain(
      "Can't reach the local backend.",
    );
    expect(el(fixture, "cdk-virtual-scroll-viewport")).toBeNull();
    const button = found(host(fixture), ".banner button", HTMLButtonElement);
    expect(button.textContent?.trim()).toBe("Retry");
    button.click();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe("InboxPage error banners", () => {
  it("shows Refresh on 404 review.not-found and Retry on throttled/forbidden", () => {
    const { fixture: notFound } = setup([
      throwError(() => new AppError(404, "review.not-found", "not found")),
    ]);
    expect(el(notFound, ".banner")?.textContent).toContain(
      "No active connection or project was found.",
    );
    expect(el(notFound, ".banner button")?.textContent?.trim()).toBe("Refresh");
  });

  it("shows a throttled banner with Retry-After seconds and Retry button", () => {
    const { fixture } = setup([
      throwError(
        () => new AppError(503, "review.throttled", "slow down", {}, 20),
      ),
    ]);
    expect(el(fixture, ".banner")?.textContent).toContain(
      "The provider is rate limiting requests. Try again in 20 s.",
    );
    expect(el(fixture, ".banner button")?.textContent?.trim()).toBe("Retry");
  });

  it("names missing scopes and offers a Create token link on review.forbidden", () => {
    const { fixture } = setup([
      throwError(
        () =>
          new AppError(
            403,
            "review.forbidden",
            "Missing scope",
            {},
            undefined,
            {
              requiredScopes: ["Code (Read & Write)"],
              tokenPageUrl: "https://dev.azure.com/acme/_usersSettings/tokens",
            },
          ),
      ),
    ]);
    const banner = el(fixture, ".banner");
    expect(banner?.textContent).toContain(
      "The token lacks Code (Read & Write).",
    );
    const link = found(
      host(fixture),
      ".banner a.token-link",
      HTMLAnchorElement,
    );
    expect(link.textContent?.trim()).toBe("Create token");
    expect(link.getAttribute("href")).toBe(
      "https://dev.azure.com/acme/_usersSettings/tokens",
    );
    expect(link.hasAttribute("target")).toBe(false);
  });
});

describe("InboxPage failures and refresh", () => {
  it("keeps the stale rows on a rejected token and Reconnect opens the token field", async () => {
    const { fixture, facade } = setup([
      of([pr(1), pr(2)]),
      throwError(() => rejected),
    ]);
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    facade.refresh();
    await TestBed.inject(ApplicationRef).whenStable();
    fixture.detectChanges();
    expect(facade.rows()).toHaveLength(2);
    expect(facade.stale()).toBe(true);
    const banner = el(fixture, ".banner");
    expect(banner?.textContent).toContain(
      "Azure DevOps rejected the token for Acme. It may have expired or been revoked.",
    );
    found(host(fixture), ".banner button", HTMLButtonElement).click();
    expect(navigate).toHaveBeenCalledWith(["connections", "c1"], {
      queryParams: { focus: "token" },
    });
  });

  it("falls back to /connections when neither rejectedConnection nor activeId is known", async () => {
    const { fixture } = setup([throwError(() => rejected)], {
      activeId: undefined,
      activeName: "",
      activeProviderName: "",
      activeConnection: undefined,
    });
    await TestBed.inject(ApplicationRef).whenStable();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    const banner = el(fixture, ".banner");
    expect(banner?.textContent).toContain(
      "The provider rejected the token. It may have expired or been revoked.",
    );
    found(host(fixture), ".banner button", HTMLButtonElement).click();
    expect(navigate).toHaveBeenCalledWith(["/connections"]);
  });

  it("refreshes on r and reports it in the footer", () => {
    const { fixture, facade } = setup([of([pr(1)]), of([pr(1), pr(2)])]);
    const footer = TestBed.inject(FooterStatus);
    expect(facade.statusMessage()).toBe("Loaded · 1 PR");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "r" }));
    fixture.detectChanges();
    expect(facade.rows()).toHaveLength(2);
    expect(facade.statusMessage()).toBe("Refreshed · 2 PRs");
    facade.setText("zzz");
    expect(footer.text()).toBe("Refreshed · 2 PRs");
  });
});
