import {
  Injector,
  createEnvironmentInjector,
  runInInjectionContext,
} from "@angular/core";
import type { EnvironmentInjector } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tickingClock } from "./ticking-clock";

describe("tickingClock", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("re-reads the clock every interval and stops when destroyed", () => {
    let time = 1;
    const env = createEnvironmentInjector(
      [],
      TestBed.inject(Injector) as EnvironmentInjector,
    );
    const ticker = runInInjectionContext(env, () =>
      tickingClock(() => time, 1000),
    );
    expect(ticker.now()).toBe(1);
    time = 2;
    vi.advanceTimersByTime(1000);
    expect(ticker.now()).toBe(2);
    time = 3;
    ticker.refresh();
    expect(ticker.now()).toBe(3);
    env.destroy();
    time = 4;
    vi.advanceTimersByTime(5000);
    expect(ticker.now()).toBe(3);
  });
});
