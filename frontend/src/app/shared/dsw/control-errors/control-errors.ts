// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { toSignal } from "@angular/core/rxjs-interop";
import type { Signal } from "@angular/core";
import type { AbstractControl, ValidationErrors } from "@angular/forms";
import { map, startWith } from "rxjs";

/**
 * The control's validation errors as a signal, so a template reads `errors()?.["required"]` instead of calling
 * `control.hasError(name)` on every change detection pass (templates-do-no-per-change-work). Must run in an injection context.
 */
export function controlErrors(
  control: AbstractControl,
): Signal<ValidationErrors | null> {
  return toSignal(
    control.events.pipe(
      map(() => control.errors),
      startWith(control.errors),
    ),
    { requireSync: true },
  );
}
