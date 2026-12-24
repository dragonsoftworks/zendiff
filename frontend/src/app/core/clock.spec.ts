// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { TestBed } from "@angular/core/testing";
import { advance, provideFixedClock } from "../../testing/clock.testing";
import { CLOCK } from "./clock";

describe("CLOCK", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses system time by default", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const expected = new Date("2026-01-01T00:00:00.000Z").getTime();
    TestBed.configureTestingModule({});
    const clock = TestBed.inject(CLOCK);
    expect(clock.now()).toBe(expected);
    expect(clock.date().getTime()).toBe(expected);
  });

  it("uses and advances a fixed clock", () => {
    TestBed.configureTestingModule({
      providers: [provideFixedClock(1_000)],
    });
    const clock = TestBed.inject(CLOCK);
    expect(clock.now()).toBe(1_000);
    expect(clock.date().getTime()).toBe(1_000);
    advance(500);
    expect(clock.now()).toBe(1_500);
    expect(clock.date().getTime()).toBe(1_500);
  });
});
