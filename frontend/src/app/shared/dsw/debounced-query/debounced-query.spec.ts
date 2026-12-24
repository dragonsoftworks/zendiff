// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Subject, finalize, firstValueFrom, of } from "rxjs";
import {
  DEFAULT_DEBOUNCE_MS,
  debouncedQuery,
  debouncedSearch,
  switchLatestDebounced,
} from "./debounced-query";

// A fixed clock for every describe below.
function useFixedClock(): void {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });
}

describe("debounced-query helpers", () => {
  useFixedClock();

  it("debounces and trims search input via debouncedSearch", () => {
    const raw = signal("");
    TestBed.configureTestingModule({});
    const query = TestBed.runInInjectionContext(() => debouncedSearch(raw));

    expect(query()).toBe("");
    raw.set("a");
    TestBed.tick();
    raw.set("  ab ");
    TestBed.tick();
    expect(query()).toBe("");

    vi.advanceTimersByTime(DEFAULT_DEBOUNCE_MS - 1);
    expect(query()).toBe("");

    vi.advanceTimersByTime(1);
    expect(query()).toBe("ab");
  });

  it("drops repeated values via debouncedQuery", () => {
    const raw = signal("first");
    TestBed.configureTestingModule({});
    const query = TestBed.runInInjectionContext(() => debouncedQuery(raw));

    TestBed.tick();
    vi.advanceTimersByTime(DEFAULT_DEBOUNCE_MS);
    expect(query()).toBe("first");

    raw.set("second");
    TestBed.tick();
    raw.set("first");
    TestBed.tick();
    vi.advanceTimersByTime(DEFAULT_DEBOUNCE_MS);
    expect(query()).toBe("first");
  });
});

describe("switchLatestDebounced", () => {
  useFixedClock();

  it("cancels superseded requests in switchLatestDebounced", async () => {
    const input$ = new Subject<string>();
    const results: string[] = [];
    const cancelled: string[] = [];
    const pending = new Map<string, Subject<string>>();

    const sub = input$
      .pipe(
        switchLatestDebounced((value) => {
          if (value === "sync") return of("sync");
          const s = new Subject<string>();
          pending.set(value, s);
          return s.pipe(finalize(() => cancelled.push(value)));
        }),
      )
      .subscribe((r) => results.push(r));

    input$.next("a");
    vi.advanceTimersByTime(DEFAULT_DEBOUNCE_MS);
    const first = pending.get("a");
    if (!first) throw new Error("expected first request");

    input$.next("ab");
    vi.advanceTimersByTime(DEFAULT_DEBOUNCE_MS);
    expect(cancelled).toEqual(["a"]);
    first.next("stale");
    const second = pending.get("ab");
    if (!second) throw new Error("expected second request");
    second.next("fresh");
    second.complete();

    expect(results).toEqual(["fresh"]);
    sub.unsubscribe();

    const syncInput$ = new Subject<string>();
    const syncPromise = firstValueFrom(
      syncInput$.pipe(switchLatestDebounced((v) => of(v))),
    );
    syncInput$.next("sync");
    vi.advanceTimersByTime(DEFAULT_DEBOUNCE_MS);
    expect(await syncPromise).toBe("sync");
  });
});
