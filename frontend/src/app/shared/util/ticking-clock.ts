import { DestroyRef, inject, signal } from "@angular/core";
import type { Signal } from "@angular/core";

/** A clock signal that re-reads `clock` every `intervalMs` until the injection context is destroyed. */
export interface TickingClock {
  /** The time of the last read, in the units of `clock`. */
  readonly now: Signal<number>;
  /** Reads the clock again now (after something that makes the shown age stale). */
  refresh(): void;
}

/** Call in an injection context (a constructor or field initializer). */
export function tickingClock(
  clock: () => number,
  intervalMs: number,
): TickingClock {
  const now = signal(clock());
  const refresh = (): void => now.set(clock());
  const timer = setInterval(refresh, intervalMs);
  inject(DestroyRef).onDestroy(() => clearInterval(timer));
  return { now: now.asReadonly(), refresh };
}
