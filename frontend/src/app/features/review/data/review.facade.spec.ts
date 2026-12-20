import { Subject, of } from "rxjs";
import { ApplicationRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { CLOCK } from "../../../core/shell/sync-status";
import {
  PULL_REQUEST_SOURCE,
  QuickFilter,
  ReviewFacade,
} from "./review.facade";
import type { PullRequest } from "./review.facade";

function pr(
  id: number,
  mine: boolean,
  now: number,
  title = `Change ${id}`,
): PullRequest {
  return {
    id,
    title,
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

function switcherStub(activeId = signal<string | undefined>("c1")) {
  return {
    activeId,
    activeName: signal("Acme"),
    activeConnection: signal(undefined),
    revision: signal(0),
  };
}

async function facade(clock?: () => number): Promise<ReviewFacade> {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: PULL_REQUEST_SOURCE,
        useValue: (now: number) =>
          of([
            pr(30, true, now),
            pr(20, false, now),
            pr(10, true, now, "Add cache"),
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

describe("ReviewFacade", () => {
  it("lists all pull requests with compact age and quick filter counts", async () => {
    const f = await facade();
    expect(f.rows().map((r) => r.id)).toEqual([30, 20, 10]);
    expect(f.rows()[0]?.age).toBe("5m");
    expect(f.quickFilters().map((q) => [q.id, q.count])).toEqual([
      [QuickFilter.All, 3],
      [QuickFilter.Mine, 2],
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
              ? of([pr(30, true, now), pr(20, false, now)])
              : afterSwitch;
          },
        },
        { provide: ConnectionSwitcher, useValue: switcherStub(activeId) },
      ],
    });
    const f = TestBed.inject(ReviewFacade);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.rows().map((r) => r.id)).toEqual([30, 20]);

    activeId.set("b");
    TestBed.tick();
    expect(f.initialLoading()).toBe(true);
    expect(f.rows()).toEqual([]);

    afterSwitch.next([pr(40, true, 0)]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.initialLoading()).toBe(false);
    expect(f.rows().map((r) => r.id)).toEqual([40]);
  });

  it("does not reload when activeId transitions from undefined to the first id", () => {
    const activeId = signal<string | undefined>(undefined);
    const source = vi.fn((now: number) => of([pr(1, true, now)]));
    TestBed.configureTestingModule({
      providers: [
        { provide: PULL_REQUEST_SOURCE, useValue: source },
        { provide: ConnectionSwitcher, useValue: switcherStub(activeId) },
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
    const source = vi.fn((now: number) => of([pr(1, true, now)]));
    TestBed.configureTestingModule({
      providers: [
        { provide: PULL_REQUEST_SOURCE, useValue: source },
        {
          provide: ConnectionSwitcher,
          useValue: {
            activeId: signal("c1"),
            activeName: signal("Acme"),
            activeConnection: signal(undefined),
            revision,
          },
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
            return calls === 1 ? of([pr(30, true, now)]) : afterRefresh;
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

    afterRefresh.next([pr(30, true, 0), pr(40, false, 0)]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.rows().map((r) => r.id)).toEqual([30, 40]);
  });
});
