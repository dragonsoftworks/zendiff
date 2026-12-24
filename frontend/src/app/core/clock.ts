// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { InjectionToken } from "@angular/core";

/** The app's one source of time: inject CLOCK instead of reading the system clock directly. */
export interface Clock {
  /** Milliseconds since the Unix epoch. */
  now(): number;
  /** The current instant as a Date. */
  date(): Date;
}

/** System time by default; tests replace it with provideFixedClock() from src/testing/clock.testing.ts. */
export const CLOCK = new InjectionToken<Clock>("CLOCK", {
  providedIn: "root",
  factory: (): Clock => ({
    now: (): number => Date.now(),
    date: (): Date => new Date(),
  }),
});
