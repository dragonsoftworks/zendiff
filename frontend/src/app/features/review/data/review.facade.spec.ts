import { Subject, of } from "rxjs";
import { ApplicationRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { CLOCK } from "../../../core/shell/sync-status";
import {
  PULL_REQUEST_SOURCE,
  QuickFilter,
  ReviewDecision,
  ReviewFacade,
} from "./review.facade";
import type { PullRequest } from "./review.facade";
import { makeReviewer } from "./review-page.testing";
import { pr, switcherStub } from "./review.testing";
import { makeIdentity } from "./threads.testing";

async function facade(clock?: () => number): Promise<ReviewFacade> {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: PULL_REQUEST_SOURCE,
        useValue: (now: number) =>
          of([
            pr(30, now, {
              reviewers: [
                makeReviewer({
                  identity: makeIdentity({ id: "u1", displayName: "Bob" }),
                  isRequired: true,
                  decision: ReviewDecision.APPROVE,
                }),
              ],
            }),
            pr(20, now, { mine: false, awaitingMyVote: true }),
            pr(10, now, { mine: true, title: "Add cache" }),
          ]),
      },
      { provide: ConnectionSwitcher, useValue: switcherStub() },
      ...(clock ? [{ provide: CLOCK, useValue: clock }] : []),
    ],
  });
  const f = TestBed.inject(ReviewFacade);
  await TestBed.inject(ApplicationRef).whenStable();
  return f;
}

describe("ReviewFacade row identity", () => {
  it("keeps row objects and unchanged lists across keystrokes", async () => {
    const f = await facade();
    const all = f.rows();
    const counts = f.quickFilters();
    f.setText("cache");
    const cache = f.rows()[0];
    expect(cache).toBe(all[2]);
    expect(cache?.rowId).toBe("pr-row-10");
    expect(cache?.openLabel).toBe("Open pull request #10 in browser");
    const narrowed = f.rows();
    f.setText("cach");
    expect(f.rows()).toBe(narrowed);
    f.setText("");
    expect(f.rows()).toBe(all);
    expect(f.quickFilters()).toBe(counts);
  });
});

describe("ReviewFacade", () => {
  it("lists all pull requests with compact age, updated label, reviewer summary and quick filter counts", async () => {
    const f = await facade();
    expect(f.rows().map((r) => r.id)).toEqual([30, 20, 10]);
    expect(f.rows()[0]?.age).toBe("5m");
    expect(f.rows()[0]?.updatedLabel).toBe("Updated 5m ago");
    expect(f.rows()[0]?.reviewerSummary?.label).toBe("1 approved, 1 required");
    expect(f.rows()[1]?.reviewerSummary).toBeUndefined();
    expect(f.quickFilters().map((q) => [q.id, q.count])).toEqual([
      [QuickFilter.All, 3],
      [QuickFilter.Mine, 2],
      [QuickFilter.AwaitingMe, 1],
    ]);
  });

  it("narrows the list by the quick filter and the text", async () => {
    const f = await facade();
    f.setQuick(QuickFilter.Mine);
    expect(f.rows().map((r) => r.id)).toEqual([30, 10]);
    f.setText("cache");
    expect(f.rows().map((r) => r.id)).toEqual([10]);
    expect(f.quickFilters()[0]?.count).toBe(1);
    f.setText("zzzz");
    expect(f.empty()).toBe(false);
    expect(f.filteredEmpty()).toBe(true);
  });

  it("updates quick-filter counts with qualifier text filters", async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (now: number) =>
            of([
              pr(1, now, { repo: "api", mine: true, awaitingMyVote: false }),
              pr(2, now, { repo: "api", mine: false, awaitingMyVote: true }),
              pr(3, now, { repo: "web", mine: true, awaitingMyVote: true }),
            ]),
        },
        { provide: ConnectionSwitcher, useValue: switcherStub() },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    f.setText("repo:api");
    expect(f.quickFilters().map((q) => [q.id, q.count])).toEqual([
      [QuickFilter.All, 2],
      [QuickFilter.Mine, 1],
      [QuickFilter.AwaitingMe, 1],
    ]);
  });
});

describe("ReviewFacade selection and reload", () => {
  it("moves the selection inside the list", async () => {
    const f = await facade();
    f.move(1);
    expect(f.selected()?.id).toBe(20);
    expect(f.selectedIndex()).toBe(1);
    f.move(-5);
    expect(f.selectedId()).toBe(30);
    f.move(9);
    expect(f.selectedId()).toBe(10);
  });

  it("selects the first row on load and when the selection drops out", async () => {
    const f = await facade();
    expect(f.selectedId()).toBe(30);
    f.select(20);
    expect(f.selectedId()).toBe(20);
    f.setText("cache");
    expect(f.selectedId()).toBe(10);
    f.setText("");
    expect(f.selectedId()).toBe(20);
    f.setQuick(QuickFilter.Mine);
    expect(f.selectedId()).toBe(30);
    f.setText("zzzz");
    expect(f.selectedId()).toBeUndefined();
  });

  it("loads the list again on reload and moves loadedAt using CLOCK", async () => {
    let now = Date.parse("2026-01-01T10:00:00Z");
    const f = await facade(() => now);
    expect(f.loadedAt()).toBe(Date.parse("2026-01-01T10:00:00Z"));
    now = Date.parse("2026-01-01T10:05:00Z");
    f.reload();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.loadedAt()).toBe(Date.parse("2026-01-01T10:05:00Z"));
  });
});

describe("ReviewFacade awaiting filter", () => {
  it("narrows the list to pull requests awaiting my vote", async () => {
    const f = await facade();
    f.setQuick(QuickFilter.AwaitingMe);
    expect(f.rows().map((r) => r.id)).toEqual([20]);
  });
});

describe("ReviewFacade connection switching", () => {
  it("clears the rows to skeleton and then shows the new rows when the connection switches", async () => {
    const activeId = signal("a");
    const afterSwitch = new Subject<PullRequest[]>();
    let calls = 0;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (now: number) => {
            calls += 1;
            return calls === 1
              ? of([pr(30, now), pr(20, now, { mine: false })])
              : afterSwitch;
          },
        },
        { provide: ConnectionSwitcher, useValue: switcherStub({ activeId }) },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.rows().map((r) => r.id)).toEqual([30, 20]);

    activeId.set("b");
    TestBed.tick();
    expect(f.initialLoading()).toBe(true);
    expect(f.rows()).toEqual([]);

    afterSwitch.next([pr(40, 0)]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.initialLoading()).toBe(false);
    expect(f.rows().map((r) => r.id)).toEqual([40]);
  });

  it("does not reload when activeId transitions from undefined to the first id", () => {
    const activeId = signal<string | undefined>(undefined);
    const source = vi.fn((now: number) => of([pr(1, now)]));
    TestBed.configureTestingModule({
      providers: [
        { provide: PULL_REQUEST_SOURCE, useValue: source },
        { provide: ConnectionSwitcher, useValue: switcherStub({ activeId }) },
      ],
    });
    TestBed.inject(ReviewFacade);
    TestBed.tick();
    expect(source).toHaveBeenCalledTimes(1);

    activeId.set("c1");
    TestBed.tick();
    expect(source).toHaveBeenCalledTimes(1);
  });
});

describe("ReviewFacade revision reload", () => {
  it("reloads when switcher revision increments even if activeId stays the same", () => {
    const revision = signal(0);
    const source = vi.fn((now: number) => of([pr(1, now)]));
    TestBed.configureTestingModule({
      providers: [
        { provide: PULL_REQUEST_SOURCE, useValue: source },
        {
          provide: ConnectionSwitcher,
          useValue: switcherStub({ revision, activeConnection: undefined }),
        },
      ],
    });
    TestBed.inject(ReviewFacade);
    TestBed.tick();
    expect(source).toHaveBeenCalledTimes(1);

    revision.set(1);
    TestBed.tick();
    expect(source).toHaveBeenCalledTimes(2);
  });
});

describe("ReviewFacade refresh", () => {
  it("keeps the rows on refresh instead of clearing to skeleton", async () => {
    const afterRefresh = new Subject<PullRequest[]>();
    let calls = 0;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (now: number) => {
            calls += 1;
            return calls === 1 ? of([pr(30, now)]) : afterRefresh;
          },
        },
        { provide: ConnectionSwitcher, useValue: switcherStub() },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.rows().map((r) => r.id)).toEqual([30]);

    f.refresh();
    TestBed.tick();
    expect(f.initialLoading()).toBe(false);
    expect(f.rows().map((r) => r.id)).toEqual([30]);

    afterRefresh.next([pr(30, 0), pr(40, 0, { mine: false })]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.rows().map((r) => r.id)).toEqual([30, 40]);
  });
});
