import { Injectable, signal } from "@angular/core";

/** The footer's right side: the shortcut hints of the current page, set by the page and cleared when it is destroyed. */
@Injectable({ providedIn: "root" })
export class ShortcutHints {
  private readonly hintsState = signal("");

  readonly hints = this.hintsState.asReadonly();

  setHints(hints: string | undefined): void {
    this.hintsState.set(hints ?? "");
  }
}
