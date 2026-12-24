// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import type { Signal } from "@angular/core";
import { toObservable, toSignal } from "@angular/core/rxjs-interop";
import {
  debounceTime,
  distinctUntilChanged,
  map,
  switchMap,
  type Observable,
  type OperatorFunction,
} from "rxjs";

export const DEFAULT_DEBOUNCE_MS = 250;

export interface DebouncedQueryOptions<T> {
  readonly delayMs?: number;
  readonly equal?: (previous: T, current: T) => boolean;
}

/**
 * Turns a typing-driven signal into a debounced, deduplicated signal for `rxResource({ params, stream })`.
 * `rxResource` cancels any previous in-flight request when `params` changes, so only the latest answer lands.
 * Must be called inside an injection context.
 */
export function debouncedQuery<T>(
  source: Signal<T>,
  options: DebouncedQueryOptions<T> = {},
): Signal<T> {
  const delayMs = options.delayMs ?? DEFAULT_DEBOUNCE_MS;
  const equal = options.equal ?? Object.is;
  const initialValue = source();
  return toSignal(
    toObservable(source).pipe(
      debounceTime(delayMs),
      distinctUntilChanged(equal),
    ),
    { initialValue },
  );
}

/** Convenience wrapper for search inputs: trims whitespace before debouncing and dropping repeats. */
export function debouncedSearch(
  source: Signal<string>,
  delayMs = DEFAULT_DEBOUNCE_MS,
): Signal<string> {
  const initialValue = source().trim();
  return toSignal(
    toObservable(source).pipe(
      map((value) => value.trim()),
      debounceTime(delayMs),
      distinctUntilChanged(),
    ),
    { initialValue },
  );
}

/**
 * RxJS operator for typing-driven request streams: debounces, drops repeats, and cancels superseded requests.
 */
export function switchLatestDebounced<T, R>(
  project: (value: T) => Observable<R>,
  options: DebouncedQueryOptions<T> = {},
): OperatorFunction<T, R> {
  const delayMs = options.delayMs ?? DEFAULT_DEBOUNCE_MS;
  const equal = options.equal ?? Object.is;
  return (source$) =>
    source$.pipe(
      debounceTime(delayMs),
      distinctUntilChanged(equal),
      switchMap(project),
    );
}
