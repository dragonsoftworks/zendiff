import { ApplicationRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Subject, of, throwError } from "rxjs";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { CLOCK } from "../../../core/shell/sync-status";
import { AppError } from "../../../shared/util/app-error";
import type { PullRequest } from "./review.model";
import { PULL_REQUEST_SOURCE, ReviewSync, TOKEN_REJECTED } from "./review-sync";

function pr(id: number, now: number): PullRequest {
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
    mine: true,
    url: `https://example.test/${id}`,
  };
}

function switcherStub(
  activeId = signal<string | undefined>("c1"),
  revision = signal(0),
) {
  return {
    activeId,
    activeName: signal("Acme"),
    activeConnection: signal<
      { id: string; name: string; active: boolean } | undefined
    >({
      id: "c1",
      name: "Acme",
      active: true,
    }),
    revision,
  };
}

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
    expect(sync.statusMessage()).toBe("Loaded · 1 PRs");

    now = Date.parse("2026-01-01T10:05:00Z");
    sync.refresh();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(sync.loadedAt()).toBe(Date.parse("2026-01-01T10:05:00Z"));
    expect(sync.statusMessage()).toBe("Refreshed · 1 PRs");
  });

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
          useValue: switcherStub(activeId, revision),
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
        { provide: ConnectionSwitcher, useValue: switcherStub() },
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
    expect(sync.list().map((r) => r.id)).toEqual([5]);
  });
});
