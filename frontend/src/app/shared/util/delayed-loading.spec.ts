import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { delayedLoading } from "./delayed-loading";
import type {
  DelayedLoadingOptions,
  DelayedLoadingState,
} from "./delayed-loading";

function setup(
  initial: boolean,
  options?: DelayedLoadingOptions,
): {
  loading: ReturnType<typeof signal<boolean>>;
  state: DelayedLoadingState;
} {
  const loading = signal(initial);
  const state = TestBed.runInInjectionContext(() =>
    delayedLoading(loading, options),
  );
  TestBed.tick();
  return { loading, state };
}

describe("delayedLoading", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("never shows the indicator for loads faster than the grace period", () => {
    const { loading, state } = setup(true);
    expect(state.visible()).toBe(false);
    expect(state.slow()).toBe(false);

    vi.advanceTimersByTime(149);
    expect(state.visible()).toBe(false);

    loading.set(false);
    TestBed.tick();
    vi.advanceTimersByTime(1000);
    expect(state.visible()).toBe(false);
    expect(state.slow()).toBe(false);
  });

  it("holds the indicator for at least 300 ms once shown", () => {
    const { loading, state } = setup(true);
    vi.advanceTimersByTime(149);
    expect(state.visible()).toBe(false);

    vi.advanceTimersByTime(1);
    expect(state.visible()).toBe(true);

    vi.advanceTimersByTime(50);
    loading.set(false);
    TestBed.tick();
    expect(state.visible()).toBe(true);

    vi.advanceTimersByTime(249);
    expect(state.visible()).toBe(true);

    vi.advanceTimersByTime(1);
    expect(state.visible()).toBe(false);
  });

  it("hides immediately when the load already lasted longer than 300 ms visible", () => {
    const { loading, state } = setup(true);
    vi.advanceTimersByTime(450);
    expect(state.visible()).toBe(true);

    loading.set(false);
    TestBed.tick();
    expect(state.visible()).toBe(false);
  });
});

describe("delayedLoading slow and lifecycle", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("flags slow after 3 s and clears it when loading stops", () => {
    const { loading, state } = setup(true);
    vi.advanceTimersByTime(2999);
    expect(state.visible()).toBe(true);
    expect(state.slow()).toBe(false);

    vi.advanceTimersByTime(1);
    expect(state.slow()).toBe(true);

    loading.set(false);
    TestBed.tick();
    expect(state.visible()).toBe(false);
    expect(state.slow()).toBe(false);
  });

  it("cancels a pending hide when loading restarts during the hold period", () => {
    const { loading, state } = setup(true);
    vi.advanceTimersByTime(200);
    expect(state.visible()).toBe(true);

    loading.set(false);
    TestBed.tick();
    vi.advanceTimersByTime(50);
    expect(state.visible()).toBe(true);

    loading.set(true);
    TestBed.tick();
    vi.advanceTimersByTime(500);
    expect(state.visible()).toBe(true);
    expect(state.slow()).toBe(false);
  });

  it("clears pending timers when destroyed", () => {
    const { state } = setup(true);
    TestBed.resetTestingModule();
    vi.advanceTimersByTime(5000);
    expect(state.visible()).toBe(false);
    expect(state.slow()).toBe(false);
  });
});
