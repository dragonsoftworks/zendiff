import { ApplicationRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Subject, firstValueFrom, of, throwError } from "rxjs";
import { ReviewService } from "../../../api";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { AppError } from "../../../shared/util/app-error";
import {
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

function switcher(activeConnection: unknown = undefined) {
  return {
    activeId: signal("c1"),
    activeName: signal("Acme"),
    activeConnection: signal(activeConnection),
    revision: signal(0),
  };
}

describe("ReviewFacade errors", () => {
  it("leaves rejectedConnection undefined when switcher has no active connection", async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: () =>
            throwError(() => new AppError(403, TOKEN_REJECTED, "rejected")),
        },
        { provide: ConnectionSwitcher, useValue: switcher(undefined) },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.tokenRejected()).toBe(true);
    expect(f.rejectedConnection()).toBeUndefined();
    expect(f.loadFailed()).toBe(true);
  });

  it("clears error and rejectedConnection immediately on reload and on next success", async () => {
    const pending = new Subject<PullRequest[]>();
    let calls = 0;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (now: number) => {
            calls += 1;
            if (calls === 1) {
              return throwError(
                () => new AppError(403, TOKEN_REJECTED, "rejected"),
              );
            }
            return calls === 2 ? pending : of([pr(5, true, now)]);
          },
        },
        {
          provide: ConnectionSwitcher,
          useValue: switcher({ id: "c1", name: "Acme", active: true }),
        },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.error()?.code).toBe(TOKEN_REJECTED);
    expect(f.rejectedConnection()?.name).toBe("Acme");

    f.reload();
    TestBed.tick();
    expect(f.error()).toBeUndefined();
    expect(f.rejectedConnection()).toBeUndefined();
    expect(f.initialLoading()).toBe(true);

    pending.next([pr(5, true, 0)]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.rows().map((r) => r.id)).toEqual([5]);
  });
});

describe("ReviewFacade stale refresh", () => {
  it("retains stale rows when refresh fails", async () => {
    let fail = false;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (now: number) =>
            fail
              ? throwError(() => new AppError(502, "review.unavailable", "x"))
              : of([pr(5, true, now)]),
        },
        { provide: ConnectionSwitcher, useValue: switcher() },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    fail = true;
    f.refresh();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.stale()).toBe(true);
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
        { provide: ConnectionSwitcher, useValue: switcher() },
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
