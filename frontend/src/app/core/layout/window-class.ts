import { BreakpointObserver, type BreakpointState } from "@angular/cdk/layout";
import { inject, Injectable, type Signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { map } from "rxjs";

/** Material 3 window size classes. */
export enum WindowClass {
  Compact = "compact",
  Medium = "medium",
  Expanded = "expanded",
  Large = "large",
}

const MEDIUM_QUERY = "(min-width: 600px)";
const EXPANDED_QUERY = "(min-width: 840px)";
const LARGE_QUERY = "(min-width: 1200px)";

function toWindowClass(state: BreakpointState): WindowClass {
  if (state.breakpoints[LARGE_QUERY] === true) return WindowClass.Large;
  if (state.breakpoints[EXPANDED_QUERY] === true) return WindowClass.Expanded;
  if (state.breakpoints[MEDIUM_QUERY] === true) return WindowClass.Medium;
  return WindowClass.Compact;
}

/** Exposes the current Material 3 window class; the one place allowed to use BreakpointObserver. */
@Injectable({ providedIn: "root" })
export class Layout {
  readonly #breakpoints = inject(BreakpointObserver);

  readonly windowClass: Signal<WindowClass> = toSignal(
    this.#breakpoints
      .observe([MEDIUM_QUERY, EXPANDED_QUERY, LARGE_QUERY])
      .pipe(map(toWindowClass)),
    { initialValue: WindowClass.Compact },
  );
}
