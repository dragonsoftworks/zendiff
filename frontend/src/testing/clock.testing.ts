// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-118-g00797e67; rerun bin/preset.
import {
  makeEnvironmentProviders,
  type EnvironmentProviders,
} from "@angular/core";
import { CLOCK, type Clock } from "../app/core/clock";

let fixedNow = 0;

const fixedClock: Clock = {
  now: () => fixedNow,
  date: () => new Date(fixedNow),
};

/** Replaces CLOCK with a fixed clock starting at ms; move it with advance(ms). */
export function provideFixedClock(ms: number): EnvironmentProviders {
  fixedNow = ms;
  return makeEnvironmentProviders([{ provide: CLOCK, useValue: fixedClock }]);
}

/** Moves the fixed clock forward by ms milliseconds. */
export function advance(ms: number): void {
  fixedNow += ms;
}
