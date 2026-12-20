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

interface LoadingContext {
  readonly visible: ReturnType<typeof signal<boolean>>;
  readonly slow: ReturnType<typeof signal<boolean>>;
  readonly graceMs: number;
  readonly minVisibleMs: number;
  readonly slowMs: number;
  grace: ReturnType<typeof setTimeout> | undefined;
  hide: ReturnType<typeof setTimeout> | undefined;
  slowTimer: ReturnType<typeof setTimeout> | undefined;
  shownAt: number | undefined;
}

function clearTimer(id: ReturnType<typeof setTimeout> | undefined): undefined {
  if (id !== undefined) {
    clearTimeout(id);
  }
  return undefined;
}

function startTimers(ctx: LoadingContext): void {
  ctx.hide = clearTimer(ctx.hide);
  if (!ctx.visible() && ctx.grace === undefined) {
    ctx.grace = setTimeout(() => {
      ctx.grace = undefined;
      ctx.shownAt = Date.now();
      ctx.visible.set(true);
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
  ctx.grace = clearTimer(ctx.grace);
  ctx.slowTimer = clearTimer(ctx.slowTimer);
  ctx.slow.set(false);
  if (!ctx.visible()) {
    return;
  }
  const elapsed = Date.now() - (ctx.shownAt ?? Date.now());
  const remaining = ctx.minVisibleMs - elapsed;
  if (remaining <= 0) {
    ctx.hide = clearTimer(ctx.hide);
    ctx.shownAt = undefined;
    ctx.visible.set(false);
    return;
  }
  if (ctx.hide === undefined) {
    ctx.hide = setTimeout(() => {
      ctx.hide = undefined;
      ctx.shownAt = undefined;
      ctx.visible.set(false);
    }, remaining);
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
    hide: undefined,
    slowTimer: undefined,
    shownAt: undefined,
  };

  effect(() => {
    const active = loading();
    untracked(() => (active ? startTimers(ctx) : stopTimers(ctx)));
  });

  inject(DestroyRef).onDestroy(() => {
    ctx.grace = clearTimer(ctx.grace);
    ctx.hide = clearTimer(ctx.hide);
    ctx.slowTimer = clearTimer(ctx.slowTimer);
  });

  return {
    visible: ctx.visible.asReadonly(),
    slow: ctx.slow.asReadonly(),
  };
}
