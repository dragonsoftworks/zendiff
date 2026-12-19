import { Injectable, computed, signal } from "@angular/core";
import type { Signal } from "@angular/core";

/** What the footer's left side shows: the text of the page that registered a source, else nothing. */
@Injectable({ providedIn: "root" })
export class FooterStatus {
  private readonly sourceState = signal<Signal<string> | undefined>(undefined);

  readonly text = computed(() => this.sourceState()?.() ?? "");

  /** A page registers its text here and clears it (`undefined`) when it is destroyed. */
  setSource(source: Signal<string> | undefined): void {
    this.sourceState.set(source);
  }
}
