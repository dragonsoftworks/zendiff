import { ApplicationRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { Subject, of, throwError } from "rxjs";
import type { Observable } from "rxjs";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import {
  ACTIVE_CONNECTION_SOURCE,
  PULL_REQUEST_SOURCE,
  ReviewFacade,
} from "../data/review.facade";
import type { PullRequest } from "../data/review.facade";
import { AppError } from "../../../shared/util/app-error";
import { InboxPage } from "./inbox.page";

function pr(id: number): PullRequest {
  return {
    id,
    title: `Change ${id}`,
    draft: false,
    repo: "web",
    author: "Ann",
    target: "main",
    source: `fix/${id}`,
    comments: 0,
    updatedAt: "2026-01-01T00:00:00Z",
    mine: id % 2 === 0,
    url: `https://example.test/${id}`,
  };
}

const rejected = new AppError(403, "review.unauthorized", "rejected");

function setup(...responses: Observable<PullRequest[]>[]): {
  fixture: ComponentFixture<InboxPage>;
  facade: ReviewFacade;
} {
  const queue = [...responses];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: PULL_REQUEST_SOURCE, useValue: () => queue.shift() },
      {
        provide: ACTIVE_CONNECTION_SOURCE,
        useValue: () => of([{ id: "c1", name: "Acme", active: true }]),
      },
      { provide: ConnectionSwitcher, useValue: { activeId: signal("c1") } },
    ],
  });
  const facade = TestBed.inject(ReviewFacade);
  const fixture = TestBed.createComponent(InboxPage);
  fixture.detectChanges();
  return { fixture, facade };
}

function el(fixture: ComponentFixture<unknown>, selector: string) {
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
    selector,
  );
}

describe("InboxPage loading states", () => {
  it("shows skeleton rows while the first load runs, then the rows", () => {
    const pending = new Subject<PullRequest[]>();
    const { fixture } = setup(pending);
    expect(el(fixture, ".skeleton .skeleton-row")).not.toBeNull();
    pending.next([pr(1), pr(2)]);
    expect(el(fixture, ".skeleton")).toBeNull();
    expect(el(fixture, "cdk-virtual-scroll-viewport")).not.toBeNull();
  });

  it("shows the empty state when nothing is open", () => {
    const { fixture } = setup(of([]));
    expect(el(fixture, ".empty")?.textContent).toContain(
      "No open pull requests",
    );
  });

  it("shows an error banner with the problem text for other failures", () => {
    const { fixture } = setup(
      throwError(() => new AppError(500, "network.unreachable", "x")),
    );
    expect(el(fixture, ".banner")?.textContent).toContain(
      "The local backend is not reachable.",
    );
    expect(el(fixture, ".banner button")).toBeNull();
    expect(el(fixture, ".empty")).toBeNull();
  });
});

describe("InboxPage error banners", () => {
  it("shows a forbidden banner without Reconnect for 403 review.forbidden", () => {
    const { fixture } = setup(
      throwError(() => new AppError(403, "review.forbidden", "missing scope")),
    );
    expect(el(fixture, ".banner")?.textContent).toContain(
      "The token lacks permission to read pull requests.",
    );
    expect(el(fixture, ".banner button")).toBeNull();
  });

  it("shows a not-found banner for 404 review.not-found", () => {
    const { fixture } = setup(
      throwError(() => new AppError(404, "review.not-found", "not found")),
    );
    expect(el(fixture, ".banner")?.textContent).toContain(
      "No active connection or project was found.",
    );
    expect(el(fixture, ".banner button")).toBeNull();
  });

  it("shows a throttled banner with Retry-After seconds for 503 review.throttled", () => {
    const { fixture } = setup(
      throwError(
        () => new AppError(503, "review.throttled", "slow down", {}, 20),
      ),
    );
    expect(el(fixture, ".banner")?.textContent).toContain(
      "Rate limited by provider. Try again in 20 s.",
    );
    expect(el(fixture, ".banner button")).toBeNull();
  });
});

describe("InboxPage failures and refresh", () => {
  it("keeps the stale rows on a rejected token and Reconnect opens the token field", async () => {
    const { fixture, facade } = setup(
      of([pr(1), pr(2)]),
      throwError(() => rejected),
    );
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
    (banner?.querySelector("button") as HTMLButtonElement).click();
    expect(navigate).toHaveBeenCalledWith(["connections", "c1"], {
      queryParams: { focus: "token" },
    });
  });

  it("shows the unnamed rejected banner and skips navigation when no connection id is known", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: () => throwError(() => rejected),
        },
        {
          provide: ACTIVE_CONNECTION_SOURCE,
          useValue: () => of([]),
        },
        { provide: ConnectionSwitcher, useValue: { activeId: signal("c1") } },
      ],
    });
    const fixture = TestBed.createComponent(InboxPage);
    fixture.detectChanges();
    await TestBed.inject(ApplicationRef).whenStable();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    const banner = el(fixture, ".banner");
    expect(banner?.textContent).toContain(
      "Azure DevOps rejected the token. It may have expired or been revoked.",
    );
    (banner?.querySelector("button") as HTMLButtonElement).click();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("refreshes on r and reports it in the footer", () => {
    const { fixture, facade } = setup(of([pr(1)]), of([pr(1), pr(2)]));
    const footer = TestBed.inject(FooterStatus);
    expect(facade.statusMessage()).toBe("Loaded · 1 PRs");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "r" }));
    fixture.detectChanges();
    expect(facade.rows()).toHaveLength(2);
    expect(facade.statusMessage()).toBe("Refreshed · 2 PRs");
    facade.setText("zzz");
    expect(footer.text()).toBe("Refreshed · 2 PRs");
  });
});
