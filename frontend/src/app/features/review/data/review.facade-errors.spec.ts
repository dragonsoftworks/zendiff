import { ApplicationRef } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Subject, firstValueFrom, of, throwError } from "rxjs";
import { ReviewService } from "../../../api";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { AppError } from "../../../shared/util/app-error";
import {
  PULL_REQUEST_SOURCE,
  PullRequestState,
  ReviewDecision,
  ReviewFacade,
  TOKEN_REJECTED,
} from "./review.facade";
import type { PullRequest } from "./review.facade";
import { pr, switcherStub } from "./review.testing";

describe("ReviewFacade errors", () => {
  it("leaves rejectedConnection undefined when switcher has no active connection", async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: () =>
            throwError(() => new AppError(403, TOKEN_REJECTED, "rejected")),
        },
        {
          provide: ConnectionSwitcher,
          useValue: switcherStub({ activeConnection: undefined }),
        },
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
            return calls === 2 ? pending : of([pr(5, now)]);
          },
        },
        {
          provide: ConnectionSwitcher,
          useValue: switcherStub({ providerName: "Azure DevOps" }),
        },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.error()?.code).toBe(TOKEN_REJECTED);
    expect(f.rejectedConnection()?.name).toBe("Acme");
    expect(f.rejectedProviderName()).toBe("Azure DevOps");

    f.reload();
    TestBed.tick();
    expect(f.error()).toBeUndefined();
    expect(f.rejectedConnection()).toBeUndefined();
    expect(f.rejectedProviderName()).toBeUndefined();
    expect(f.initialLoading()).toBe(true);

    pending.next([pr(5, 0)]);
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
              : of([pr(5, now)]),
        },
        { provide: ConnectionSwitcher, useValue: switcherStub() },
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
    const ann = { id: "a1", displayName: "Ann", isGroup: false };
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
                  state: PullRequestState.OPEN,
                  repositoryId: "repo-7",
                  repo: "api",
                  author: ann,
                  target: "main",
                  source: "feat/map",
                  commentCount: 3,
                  reviewers: [
                    {
                      identity: ann,
                      isRequired: true,
                      decision: ReviewDecision.APPROVE,
                    },
                  ],
                  createdAt,
                  updatedAt: createdAt,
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
      expect.objectContaining({
        id: 7,
        state: PullRequestState.OPEN,
        repositoryId: "repo-7",
        author: "Ann",
        comments: 3,
        reviewers: [
          {
            identity: ann,
            isRequired: true,
            decision: ReviewDecision.APPROVE,
          },
        ],
        updatedAt: createdAt,
      }),
    ]);
  });
});

describe("default PULL_REQUEST_SOURCE url and decision", () => {
  function listWith(url: string, myDecision?: ReviewDecision) {
    const ann = { id: "a1", displayName: "Ann", isGroup: false };
    const at = "2026-01-01T00:00:00Z";
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ReviewService,
          useValue: {
            reviewList: () =>
              of([
                {
                  id: 1,
                  title: "t",
                  draft: false,
                  state: PullRequestState.OPEN,
                  repositoryId: "r",
                  repo: "api",
                  author: ann,
                  target: "main",
                  source: "s",
                  commentCount: 0,
                  reviewers: [],
                  createdAt: at,
                  updatedAt: at,
                  mine: false,
                  myDecision,
                  url,
                },
              ]),
          },
        },
      ],
    });
    return firstValueFrom(TestBed.inject(PULL_REQUEST_SOURCE)(0));
  }

  it("drops a provider url that is not http(s)", async () => {
    expect(
      (await listWith(["javascript", "alert(1)"].join(":")))[0]?.url,
    ).toBeUndefined();
  });

  it("keeps an https url and the current user's decision", async () => {
    const [item] = await listWith(
      "https://example.test/1",
      ReviewDecision.WAIT,
    );
    expect(item?.url).toBe("https://example.test/1");
    expect(item?.myDecision).toBe(ReviewDecision.WAIT);
  });
});

describe("ReviewFacade empty move", () => {
  it("handles move() on an empty list", async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PULL_REQUEST_SOURCE, useValue: () => of([]) },
        { provide: ConnectionSwitcher, useValue: switcherStub() },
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
