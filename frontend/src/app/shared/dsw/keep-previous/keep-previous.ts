// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import {
  computed,
  effect,
  untracked,
  type Resource,
  type Signal,
} from "@angular/core";

/**
 * Route data stays on screen while the next loads (route-data-stays-on-screen-while-the-next-loads). A `resource` / `rxResource` with `params` clears its
 * value the moment `params` change; `keepPrevious(res)` keeps the last resolved value until the new one arrives, whether or not anything read it in between.
 * `idle` (params undefined) clears it; an error clears it too (the error replaces the content, `res.error()` reports it).
 *
 * `resetOn` is an optional key signal (e.g. the route kind): when the key differs from the one the kept value was
 * resolved under, the kept value is dropped, so the view shows blank/loading instead of the other kind's content.
 *
 * `readonly rows = keepPrevious(this.rowsResource);` in a `*.facade.ts`; show a progress bar from `res.isLoading()`.
 */
export function keepPrevious<T>(
  res: Resource<T>,
  options: { readonly resetOn?: Signal<unknown> } = {},
): Signal<T | undefined> {
  const { resetOn } = options;
  // The last value is tracked by an effect that runs on every change, so it does not matter whether anything read
  // the result before `params` changed. The effect writes plain variables, never a signal.
  let last: T | undefined;
  let lastKey: unknown;
  effect(() => {
    const status = res.status();
    if (status === "idle" || status === "error") last = undefined;
    else if (res.hasValue()) {
      last = res.value();
      lastKey = resetOn ? untracked(resetOn) : undefined;
    }
  });
  return computed(() => {
    const status = res.status();
    if (status === "error") return undefined;
    if (status === "loading") {
      return resetOn && resetOn() !== lastKey ? undefined : last;
    }
    return res.hasValue() ? res.value() : undefined;
  });
}
