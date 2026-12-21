import { ApplicationRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Subject, of, throwError } from "rxjs";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { CLOCK } from "../../../core/shell/sync-status";
import { AppError } from "../../../shared/util/app-error";
import type { PullRequest } from "./review.model";
import { pr, switcherStub } from "./review.testing";
import {
  PULL_REQUEST_SOURCE,
  ReviewSync,
  TOKEN_REJECTED,
} from "./review-sync.facade";

describe("ReviewSync", () => {
  it("loads pull requests, tracks statusMessage and moves loadedAt via CLOCK", async () => {
    let now = Date.parse("2026-01-01T10:00:00Z");
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (t: number) => of([pr(1, t)]),
        },
        { provide: ConnectionSwitcher, useValue: switcherStub() },
        { provide: CLOCK, useValue: () => now },
      ],
    });
    const sync = TestBed.inject(ReviewSync);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.loaded()).toBe(true);
    expect(sync.list().map((r) => r.id)).toEqual([1]);
    expect(sync.loadedAt()).toBe(Date.parse("2026-01-01T10:00:00Z"));
    expect(sync.statusMessage()).toBe("Loaded · 1 PR");

    now = Date.parse("2026-01-01T10:05:00Z");
    sync.refresh();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.loadedAt()).toBe(Date.parse("2026-01-01T10:05:00Z"));
    expect(sync.statusMessage()).toBe("Refreshed · 1 PR");
  });

  it("formats plural status counts with locale grouping", async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (t: number) =>
            of(Array.from({ length: 1000 }, (_, i) => pr(i + 1, t))),
        },
        { provide: ConnectionSwitcher, useValue: switcherStub() },
      ],
    });
    const sync = TestBed.inject(ReviewSync);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.statusMessage()).toBe("Loaded · 1,000 PRs");
    sync.refresh();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.statusMessage()).toBe("Refreshed · 1,000 PRs");
  });
});

describe("ReviewSync connection cache", () => {
  it("shows cached rows immediately on switch back, refreshes in background, and skeletons only unseen connections", async () => {
    const activeId = signal<string | undefined>("c1");
    const c1Refresh = new Subject<PullRequest[]>();
    const c2Load = new Subject<PullRequest[]>();
    let calls = 0;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (t: number) => {
            calls += 1;
            if (calls === 1) return of([pr(1, t), pr(2, t)]);
            if (calls === 2) return c2Load;
            return c1Refresh;
          },
        },
        { provide: ConnectionSwitcher, useValue: switcherStub({ activeId }) },
      ],
    });
    const sync = TestBed.inject(ReviewSync);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.list().map((r) => r.id)).toEqual([1, 2]);
    expect(sync.refreshing()).toBe(false);

    // c2 was never loaded this session: show skeleton rows.
    activeId.set("c2");
    TestBed.tick();
    expect(sync.initialLoading()).toBe(true);
    expect(sync.refreshing()).toBe(false);
    expect(sync.list()).toEqual([]);

    c2Load.next([pr(20, 0)]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.list().map((r) => r.id)).toEqual([20]);

    // Switching back to c1 shows cached rows immediately and refreshes in background.
    activeId.set("c1");
    TestBed.tick();
    expect(sync.initialLoading()).toBe(false);
    expect(sync.refreshing()).toBe(true);
    expect(sync.list().map((r) => r.id)).toEqual([1, 2]);

    c1Refresh.next([pr(1, 0), pr(2, 0), pr(3, 0)]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.refreshing()).toBe(false);
    expect(sync.list().map((r) => r.id)).toEqual([1, 2, 3]);
  });
});

describe("ReviewSync reload vs refresh", () => {
  it("clears last-good rows on reload and keeps them on refresh", async () => {
    const pending = new Subject<PullRequest[]>();
    let calls = 0;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (t: number) => {
            calls += 1;
            return calls === 1 ? of([pr(1, t)]) : pending;
          },
        },
        { provide: ConnectionSwitcher, useValue: switcherStub() },
      ],
    });
    const sync = TestBed.inject(ReviewSync);
    await TestBed.inject(ApplicationRef).whenStable();

    sync.refresh();
    TestBed.tick();
    expect(sync.initialLoading()).toBe(false);
    expect(sync.list().map((r) => r.id)).toEqual([1]);

    sync.reload();
    TestBed.tick();
    expect(sync.initialLoading()).toBe(true);
    expect(sync.list()).toEqual([]);

    pending.next([pr(2, 0)]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.list().map((r) => r.id)).toEqual([2]);
  });
});

describe("ReviewSync reloads and errors", () => {
  it("reloads on activeId change or revision bump, not on initial undefined to id", () => {
    const activeId = signal<string | undefined>(undefined);
    const revision = signal(0);
    const source = vi.fn((t: number) => of([pr(1, t)]));
    TestBed.configureTestingModule({
      providers: [
        { provide: PULL_REQUEST_SOURCE, useValue: source },
        {
          provide: ConnectionSwitcher,
          useValue: switcherStub({ activeId, revision }),
        },
      ],
    });
    TestBed.inject(ReviewSync);
    TestBed.tick();
    expect(source).toHaveBeenCalledTimes(1);

    activeId.set("c1");
    TestBed.tick();
    expect(source).toHaveBeenCalledTimes(1);

    activeId.set("c2");
    TestBed.tick();
    expect(source).toHaveBeenCalledTimes(2);

    revision.set(1);
    TestBed.tick();
    expect(source).toHaveBeenCalledTimes(3);
  });

  it("reports tokenRejected and stale state when refresh fails", async () => {
    let fail = false;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (t: number) =>
            fail
              ? throwError(() => new AppError(403, TOKEN_REJECTED, "rejected"))
              : of([pr(5, t)]),
        },
        {
          provide: ConnectionSwitcher,
          useValue: switcherStub({ providerName: "Azure DevOps" }),
        },
      ],
    });
    const sync = TestBed.inject(ReviewSync);
    await TestBed.inject(ApplicationRef).whenStable();
    fail = true;
    sync.refresh();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.stale()).toBe(true);
    expect(sync.tokenRejected()).toBe(true);
    expect(sync.rejectedConnection()?.name).toBe("Acme");
    expect(sync.rejectedProviderName()).toBe("Azure DevOps");
    expect(sync.list().map((r) => r.id)).toEqual([5]);
  });
});

describe("ReviewSync connection list ordering", () => {
  it("waits for the connection list before reloading, so rows are never cached under the old id", async () => {
    const activeId = signal<string | undefined>("c1");
    const revision = signal(0);
    const loading = signal(false);
    // The backend answers for whichever connection is active there; the stub list follows `server`.
    let server = "c1";
    const source = vi.fn((t: number) => of([pr(server === "c1" ? 1 : 2, t)]));
    TestBed.configureTestingModule({
      providers: [
        { provide: PULL_REQUEST_SOURCE, useValue: source },
        {
          provide: ConnectionSwitcher,
          useValue: switcherStub({ activeId, revision, loading }),
        },
      ],
    });
    const sync = TestBed.inject(ReviewSync);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.list().map((r) => r.id)).toEqual([1]);

    // Switcher reload: the list is loading, activeId is still c1, the backend switched to c2.
    server = "c2";
    loading.set(true);
    revision.set(1);
    TestBed.tick();
    expect(source).toHaveBeenCalledTimes(1);

    activeId.set("c2");
    loading.set(false);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.list().map((r) => r.id)).toEqual([2]);

    // Back to c1: its cached rows are the c1 rows, not c2's.
    server = "c1";
    activeId.set("c1");
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.list().map((r) => r.id)).toEqual([1]);
  });
});

describe("ReviewSync first construction", () => {
  it("does not cache the first load under the old active id while the connection list settles", async () => {
    const activeId = signal<string | undefined>("c1");
    const loading = signal(true);
    const c1Load = new Subject<PullRequest[]>();
    let backBack = false;
    const source = vi.fn((t: number) => (backBack ? c1Load : of([pr(2, t)])));
    TestBed.configureTestingModule({
      providers: [
        { provide: PULL_REQUEST_SOURCE, useValue: source },
        {
          provide: ConnectionSwitcher,
          useValue: switcherStub({ activeId, loading }),
        },
      ],
    });
    // Built right after a create: activeId is still c1 while the backend already answers for c2.
    const sync = TestBed.inject(ReviewSync);
    await TestBed.inject(ApplicationRef).whenStable();

    activeId.set("c2");
    loading.set(false);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.list().map((r) => r.id)).toEqual([2]);

    // Back to c1: nothing of c2 may sit in c1's cache slot.
    backBack = true;
    activeId.set("c1");
    TestBed.tick();
    TestBed.tick();
    expect(sync.list()).toEqual([]);
    c1Load.next([pr(1, 0)]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.list().map((r) => r.id)).toEqual([1]);
  });
});
