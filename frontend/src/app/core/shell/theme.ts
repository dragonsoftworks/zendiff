import { DOCUMENT } from "@angular/common";
import { Injectable, computed, inject, signal } from "@angular/core";
import { SettingsService, ThemeChoice } from "../../api";

/**
 * The colour theme: a light/dark switch. Toggles the `light` class on `html`.
 * Starts dark so the first paint is right, then applies the stored choice.
 */
@Injectable({ providedIn: "root" })
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly client = inject(SettingsService);
  private readonly choiceState = signal<ThemeChoice>(ThemeChoice.DARK);
  private changed = false;

  readonly choice = this.choiceState.asReadonly();
  /** True when the page shows the light scheme. */
  readonly light = computed(() => this.choiceState() === ThemeChoice.LIGHT);

  constructor() {
    this.apply();
    this.client.settingsGet().subscribe({
      next: (preferences) => {
        if (!this.changed) {
          this.choiceState.set(preferences.theme);
          this.apply();
        }
      },
      // The stored choice is unreadable: stay dark.
      error: () => undefined,
    });
  }

  /** Flip light and dark now and store it; a failed store puts the previous choice back. */
  toggle(): void {
    const previous = this.choiceState();
    const next =
      previous === ThemeChoice.LIGHT ? ThemeChoice.DARK : ThemeChoice.LIGHT;
    this.changed = true;
    this.choiceState.set(next);
    this.apply();
    this.client.settingsPut({ theme: next }).subscribe({
      error: () => {
        this.choiceState.set(previous);
        this.apply();
      },
    });
  }

  private apply(): void {
    this.document.documentElement.classList.toggle("light", this.light());
  }
}
