import {
  DestroyRef,
  Injectable,
  InjectionToken,
  computed,
  inject,
  signal,
} from "@angular/core";
import type { CanDeactivateFn } from "@angular/router";

/** Confirms leaving a page with unsaved changes; override in app.config.ts to use a Material dialog. */
export const UNSAVED_CHANGES_CONFIRM = new InjectionToken<
  () => boolean | Promise<boolean>
>("UNSAVED_CHANGES_CONFIRM", {
  providedIn: "root",
  factory: () => () =>
    globalThis.confirm(
      $localize`:@@core.unsavedChanges.confirm:You have unsaved changes. Leave without saving?`,
    ),
});

/**
 * Single source of truth for dirty edit state: drives both the router's unsavedChangesGuard
 * (canDeactivate) and the window beforeunload prompt on tab close.
 */
@Injectable({ providedIn: "root" })
export class UnsavedChanges {
  readonly #sources = signal<readonly (() => boolean)[]>([]);
  readonly #destroyRef = inject(DestroyRef);

  readonly dirty = computed(() => this.#sources().some((isDirty) => isDirty()));

  constructor() {
    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      if (this.hasUnsavedChanges()) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    this.#destroyRef.onDestroy(() =>
      window.removeEventListener("beforeunload", onBeforeUnload),
    );
  }

  hasUnsavedChanges(): boolean {
    return this.#sources().some((isDirty) => isDirty());
  }

  /** Registers a dirty predicate and unregisters it automatically when the caller's DestroyRef fires. */
  track(isDirty: () => boolean, destroyRef: DestroyRef): void {
    this.#sources.update((list) => [...list, isDirty]);
    destroyRef.onDestroy(() =>
      this.#sources.update((list) => list.filter((entry) => entry !== isDirty)),
    );
  }
}

/** Route guard paired with UnsavedChanges: prompts before leaving a route with unsaved edits. */
export const unsavedChangesGuard: CanDeactivateFn<unknown> = () => {
  const unsaved = inject(UnsavedChanges);
  if (!unsaved.hasUnsavedChanges()) return true;
  return inject(UNSAVED_CHANGES_CONFIRM)();
};
