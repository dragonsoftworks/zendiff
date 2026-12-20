import { ApplicationRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { firstValueFrom, of, throwError } from "rxjs";
import { ReviewService } from "../../../api";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { AppError } from "../../../shared/util/app-error";
import {
  ACTIVE_CONNECTION_SOURCE,
  PULL_REQUEST_SOURCE,
  ReviewFacade,
  TOKEN_REJECTED,
} from "./review.facade";
import type { PullRequest } from "./review.facade";

function pr(id: number, mine: boolean, now: number): PullRequest {
  return {
    id,
    title: `Change ${id}`,
    draft: false,
    repo: "web",
    author: "Ann",
    target: "main",
    source: `fix/${id}`,
    comments: 0,
    updatedAt: new Date(now - 5 * 60_000).toISOString(),
    mine,
    url: `https://example.test/${id}`,
  };
}

describe("ReviewFacade errors", () => {
  it("leaves rejectedConnection undefined when active connection lookup fails", async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: () =>
            throwError(() => new AppError(403, TOKEN_REJECTED, "rejected")),
        },
        {
          provide: ACTIVE_CONNECTION_SOURCE,
          useValue: () => throwError(() => new Error("lookup failed")),
        },
        { provide: ConnectionSwitcher, useValue: { activeId: signal("c1") } },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.tokenRejected()).toBe(true);
    expect(f.rejectedConnection()).toBeUndefined();
  });

  it("clears error and rejectedConnection on the next successful load", async () => {
    let fail = true;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (now: number) =>
            fail
              ? throwError(() => new AppError(403, TOKEN_REJECTED, "rejected"))
              : of([pr(5, true, now)]),
        },
        {
          provide: ACTIVE_CONNECTION_SOURCE,
          useValue: () => of([{ id: "c1", name: "Acme", active: true }]),
        },
        { provide: ConnectionSwitcher, useValue: { activeId: signal("c1") } },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.error()?.code).toBe(TOKEN_REJECTED);
    expect(f.rejectedConnection()?.name).toBe("Acme");

    fail = false;
    f.refresh();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.error()).toBeUndefined();
    expect(f.rejectedConnection()).toBeUndefined();
    expect(f.rows().map((r) => r.id)).toEqual([5]);
  });
});

describe("ReviewFacade defaults", () => {
  it("maps ReviewService.reviewList items in the default PULL_REQUEST_SOURCE", async () => {
    const createdAt = "2026-01-01T00:00:00Z";
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ReviewService,
          useValue: {
            reviewList: () =>
              of([
                {
                  id: 7,
                  title: "Default map",
                  draft: false,
                  repo: "api",
                  author: "Ann",
                  target: "main",
                  source: "feat/map",
                  createdAt,
                  mine: true,
                  url: "https://example.test/7",
                },
              ]),
          },
        },
      ],
    });
    const source = TestBed.inject(PULL_REQUEST_SOURCE);
    const items = await firstValueFrom(source(0));
    expect(items).toEqual([
      {
        id: 7,
        title: "Default map",
        draft: false,
        repo: "api",
        author: "Ann",
        target: "main",
        source: "feat/map",
        comments: 0,
        updatedAt: createdAt,
        mine: true,
        url: "https://example.test/7",
      },
    ]);
  });

  it("handles move() on an empty list", async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PULL_REQUEST_SOURCE, useValue: () => of([]) },
        { provide: ConnectionSwitcher, useValue: { activeId: signal("c1") } },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    f.move(1);
    f.move(-1);
    expect(f.selectedId()).toBeUndefined();
    expect(f.selectedIndex()).toBe(-1);
  });
});
