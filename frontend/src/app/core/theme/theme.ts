import { DOCUMENT } from "@angular/common";
import {
  ErrorHandler,
  Injectable,
  InjectionToken,
  computed,
  inject,
  signal,
} from "@angular/core";
import { firstValueFrom } from "rxjs";
import { SettingsService, ThemeChoice } from "../../api";
import { DswThemeChoice } from "../../shared/dsw/theme-switch/theme-switch.component";

/** Where the theme choice is kept: the settings API, or an in-memory stand-in in tests. */
interface ThemeStore {
  load(): Promise<`${DswThemeChoice}` | undefined>;
  save(choice: `${DswThemeChoice}`): Promise<void>;
}

const THEME_STORE = new InjectionToken<ThemeStore>("THEME_STORE", {
  providedIn: "root",
  factory: (): ThemeStore => {
    const client = inject(SettingsService);
    return {
      async load() {
        const preferences = await firstValueFrom(client.settingsGet());
        return preferences.theme === ThemeChoice.LIGHT
          ? DswThemeChoice.Light
          : DswThemeChoice.Dark;
      },
      async save(choice) {
        await firstValueFrom(
          client.settingsPut({
            theme: choice === "light" ? ThemeChoice.LIGHT : ThemeChoice.DARK,
          }),
        );
      },
    };
  },
});

/**
 * The colour theme: system, light or dark. Starts dark so the first paint is right, then applies the stored
 * choice. `system` follows `prefers-color-scheme`; `html` always carries one explicit class.
 */
@Injectable({ providedIn: "root" })
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly errors = inject(ErrorHandler);
  private readonly store = inject(THEME_STORE);
  private readonly choiceState = signal<`${DswThemeChoice}`>(
    DswThemeChoice.Dark,
  );
  private readonly systemDark = signal(true);
  private changed = false;

  /** Settles when the stored choice has been read and applied (or reported). */
  readonly ready: Promise<void>;

  /** The chosen scheme. */
  readonly choice = this.choiceState.asReadonly();

  /** True when the page shows the light scheme. */
  readonly light = computed(() => {
    const choice = this.choiceState();
    return choice === "light" || (choice === "system" && !this.systemDark());
  });

  constructor() {
    const view = this.document.defaultView;
    const query =
      typeof view?.matchMedia === "function"
        ? view.matchMedia("(prefers-color-scheme: dark)")
        : undefined;
    if (query) {
      this.systemDark.set(query.matches);
      query.addEventListener("change", (event) => {
        this.systemDark.set(event.matches);
        this.apply();
      });
    }
    this.apply();
    this.ready = this.load();
  }

  private async load(): Promise<void> {
    try {
      const stored = await this.store.load();
      if (stored !== undefined && !this.changed) {
        this.choiceState.set(stored);
        this.apply();
      }
    } catch (error) {
      // The stored choice is unreadable: stay dark, and report why.
      this.errors.handleError(error);
    }
  }

  /** Switch now and store the resolved scheme; a failed store puts the previous choice back. */
  async set(choice: `${DswThemeChoice}`): Promise<void> {
    const previous = this.choiceState();
    if (choice === previous) return;
    this.changed = true;
    this.choiceState.set(choice);
    this.apply();
    try {
      await this.store.save(this.resolved(choice));
    } catch (error) {
      this.choiceState.set(previous);
      this.apply();
      this.errors.handleError(error);
    }
  }

  private resolved(choice: `${DswThemeChoice}`): `${DswThemeChoice}` {
    if (choice !== "system") return choice;
    return this.systemDark() ? DswThemeChoice.Dark : DswThemeChoice.Light;
  }

  private apply(): void {
    const root = this.document.documentElement.classList;
    const light = this.light();
    root.toggle("light", light);
    root.toggle("dark", !light);
  }
}
