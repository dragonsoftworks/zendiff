import { DestroyRef, effect, inject, signal, untracked } from "@angular/core";
import type { Signal } from "@angular/core";

const DEFAULT_GRACE_MS = 150;
const DEFAULT_MIN_VISIBLE_MS = 300;
const DEFAULT_SLOW_MS = 3000;

export interface DelayedLoadingOptions {
  /** Delay before showing the indicator (ms). Default: 150. */
  readonly graceMs?: number;
  /** Minimum time the indicator stays visible once shown (ms). Default: 300. */
  readonly minVisibleMs?: number;
  /** Elapsed loading time before `slow` becomes true (ms). Default: 3000. */
  readonly slowMs?: number;
}

export interface DelayedLoadingState {
  /** True once loading outlasts `graceMs`, held for at least `minVisibleMs`. */
  readonly visible: Signal<boolean>;
  /** True once loading outlasts `slowMs` while still active. */
  readonly slow: Signal<boolean>;
}

enum TimerName {
  Grace = "grace",
  Hold = "hold",
  Slow = "slowTimer",
}

interface LoadingContext {
  readonly visible: ReturnType<typeof signal<boolean>>;
  readonly slow: ReturnType<typeof signal<boolean>>;
  readonly graceMs: number;
  readonly minVisibleMs: number;
  readonly slowMs: number;
  active: boolean;
  grace: ReturnType<typeof setTimeout> | undefined;
  /** Runs while the shown indicator has not yet stayed `minVisibleMs`. */
  hold: ReturnType<typeof setTimeout> | undefined;
  slowTimer: ReturnType<typeof setTimeout> | undefined;
}

function clearTimer(ctx: LoadingContext, name: TimerName): void {
  clearTimeout(ctx[name]);
  ctx[name] = undefined;
}

function show(ctx: LoadingContext): void {
  ctx.grace = undefined;
  ctx.visible.set(true);
  ctx.hold = setTimeout(() => {
    ctx.hold = undefined;
    if (!ctx.active) {
      ctx.visible.set(false);
    }
  }, ctx.minVisibleMs);
}

function startTimers(ctx: LoadingContext): void {
  ctx.active = true;
  if (!ctx.visible() && ctx.grace === undefined) {
    ctx.grace = setTimeout(() => {
      show(ctx);
    }, ctx.graceMs);
  }
  if (!ctx.slow() && ctx.slowTimer === undefined) {
    ctx.slowTimer = setTimeout(() => {
      ctx.slowTimer = undefined;
      ctx.slow.set(true);
    }, ctx.slowMs);
  }
}

function stopTimers(ctx: LoadingContext): void {
  ctx.active = false;
  clearTimer(ctx, TimerName.Grace);
  clearTimer(ctx, TimerName.Slow);
  ctx.slow.set(false);
  if (ctx.hold === undefined) {
    ctx.visible.set(false);
  }
}

/**
 * Anti-flash loading state derived from a boolean signal (PRD §4 / UI.md §4):
 * waits `graceMs` before showing, keeps visible for at least `minVisibleMs`
 * once shown, and flags `slow` after `slowMs`. Must run in an injection context.
 */
export function delayedLoading(
  loading: Signal<boolean>,
  options: DelayedLoadingOptions = {},
): DelayedLoadingState {
  const ctx: LoadingContext = {
    visible: signal(false),
    slow: signal(false),
    graceMs: options.graceMs ?? DEFAULT_GRACE_MS,
    minVisibleMs: options.minVisibleMs ?? DEFAULT_MIN_VISIBLE_MS,
    slowMs: options.slowMs ?? DEFAULT_SLOW_MS,
    grace: undefined,
    active: false,
    hold: undefined,
    slowTimer: undefined,
  };

  effect(() => {
    const active = loading();
    untracked(() => {
      if (active) {
        startTimers(ctx);
      } else {
        stopTimers(ctx);
      }
    });
  });

  inject(DestroyRef).onDestroy(() => {
    clearTimer(ctx, TimerName.Grace);
    clearTimer(ctx, TimerName.Hold);
    clearTimer(ctx, TimerName.Slow);
  });

  return {
    visible: ctx.visible.asReadonly(),
    slow: ctx.slow.asReadonly(),
  };
}
