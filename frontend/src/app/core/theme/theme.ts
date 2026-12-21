import { DOCUMENT } from "@angular/common";
import {
  ErrorHandler,
  Injectable,
  computed,
  inject,
  signal,
} from "@angular/core";
import { firstValueFrom } from "rxjs";
import { SettingsService, ThemeChoice } from "../../api";

/**
 * The colour theme: a light/dark switch. Toggles the `light` class on `html`.
 * Starts dark so the first paint is right, then applies the stored choice.
 */
@Injectable({ providedIn: "root" })
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly errors = inject(ErrorHandler);
  private readonly client = inject(SettingsService);
  private readonly choiceState = signal<ThemeChoice>(ThemeChoice.DARK);
  private changed = false;

  readonly choice = this.choiceState.asReadonly();
  /** True when the page shows the light scheme. */
  readonly light = computed(() => this.choiceState() === ThemeChoice.LIGHT);

  constructor() {
    this.apply();
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const preferences = await firstValueFrom(this.client.settingsGet());
      if (!this.changed) {
        this.choiceState.set(preferences.theme);
        this.apply();
      }
    } catch (error) {
      // The stored choice is unreadable: stay dark, and report why.
      this.errors.handleError(error);
    }
  }

  /** Flip light and dark now and store it; a failed store puts the previous choice back. */
  async toggle(): Promise<void> {
    const previous = this.choiceState();
    const next =
      previous === ThemeChoice.LIGHT ? ThemeChoice.DARK : ThemeChoice.LIGHT;
    this.changed = true;
    this.choiceState.set(next);
    this.apply();
    try {
      await firstValueFrom(this.client.settingsPut({ theme: next }));
    } catch (error) {
      this.choiceState.set(previous);
      this.apply();
      this.errors.handleError(error);
    }
  }

  /** Desktop always sets one explicit class (angular.md section 9, Theme): `index.html` starts dark. */
  private apply(): void {
    const root = this.document.documentElement.classList;
    root.toggle("light", this.light());
    root.toggle("dark", !this.light());
  }
}
