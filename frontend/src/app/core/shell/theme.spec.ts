import { TestBed } from "@angular/core/testing";
import { Subject, of, throwError } from "rxjs";
import { SettingsService, ThemeChoice } from "../../api";
import type { PreferencesResponse } from "../../api";
import { Theme } from "./theme";

const isLight = () => document.documentElement.classList.contains("light");

function create(
  stored: unknown,
  put: () => unknown = () => of({ theme: ThemeChoice.DARK }),
): Theme {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: SettingsService,
        useValue: { settingsGet: () => stored, settingsPut: put },
      },
    ],
  });
  return TestBed.inject(Theme);
}

afterEach(() => document.documentElement.classList.remove("light"));

describe("Theme", () => {
  it("starts dark and applies the stored choice when it arrives", () => {
    const stored = new Subject<PreferencesResponse>();
    create(stored);
    expect(isLight()).toBe(false);

    stored.next({ theme: ThemeChoice.LIGHT });

    expect(isLight()).toBe(true);
  });

  it("flips between light and dark and stores each pick", () => {
    const put = vi.fn(() => of({ theme: ThemeChoice.LIGHT }));
    const theme = create(of({ theme: ThemeChoice.DARK }), put);

    theme.toggle();
    expect(isLight()).toBe(true);
    expect(put).toHaveBeenLastCalledWith({ theme: "LIGHT" });

    theme.toggle();
    expect(isLight()).toBe(false);
    expect(put).toHaveBeenLastCalledWith({ theme: "DARK" });
  });

  it("keeps a flip made before the stored choice arrives", () => {
    const stored = new Subject<PreferencesResponse>();
    const theme = create(stored);
    theme.toggle();

    stored.next({ theme: ThemeChoice.DARK });

    expect(theme.choice()).toBe(ThemeChoice.LIGHT);
    expect(isLight()).toBe(true);
  });

  it("stays dark when the stored choice cannot be read", () => {
    const theme = create(throwError(() => new Error("down")));
    expect(theme.choice()).toBe(ThemeChoice.DARK);
  });

  it("puts the previous choice back when storing fails", () => {
    const theme = create(of({ theme: ThemeChoice.DARK }), () =>
      throwError(() => new Error("down")),
    );
    theme.toggle();
    expect(theme.choice()).toBe(ThemeChoice.DARK);
    expect(isLight()).toBe(false);
  });
});
