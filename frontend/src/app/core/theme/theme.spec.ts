import { ErrorHandler } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Subject, of, throwError } from "rxjs";
import { SettingsService, ThemeChoice } from "../../api";
import type { PreferencesResponse } from "../../api";
import { Theme } from "./theme";

/** One explicit class at a time: light xor dark. */
const isLight = () => {
  const root = document.documentElement.classList;
  expect(root.contains("light")).toBe(!root.contains("dark"));
  return root.contains("light");
};

const handleError = vi.fn();

function create(
  stored: unknown,
  put: () => unknown = () => of({ theme: ThemeChoice.DARK }),
): Theme {
  TestBed.configureTestingModule({
    providers: [
      { provide: ErrorHandler, useValue: { handleError } },
      {
        provide: SettingsService,
        useValue: { settingsGet: () => stored, settingsPut: put },
      },
    ],
  });
  return TestBed.inject(Theme);
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

afterEach(() => {
  handleError.mockClear();
  document.documentElement.classList.remove("light", "dark");
});

describe("Theme", () => {
  it("starts dark and applies the stored choice when it arrives", async () => {
    const stored = new Subject<PreferencesResponse>();
    create(stored);
    expect(isLight()).toBe(false);

    stored.next({ theme: ThemeChoice.LIGHT });
    await settle();

    expect(isLight()).toBe(true);
  });

  it("flips between light and dark and stores each pick", async () => {
    const put = vi.fn(() => of({ theme: ThemeChoice.LIGHT }));
    const theme = create(of({ theme: ThemeChoice.DARK }), put);

    await theme.toggle();
    expect(isLight()).toBe(true);
    expect(put).toHaveBeenLastCalledWith({ theme: "LIGHT" });

    await theme.toggle();
    expect(isLight()).toBe(false);
    expect(put).toHaveBeenLastCalledWith({ theme: "DARK" });
  });

  it("keeps a flip made before the stored choice arrives", async () => {
    const stored = new Subject<PreferencesResponse>();
    const theme = create(stored);
    await theme.toggle();

    stored.next({ theme: ThemeChoice.DARK });
    await settle();

    expect(theme.choice()).toBe(ThemeChoice.LIGHT);
    expect(isLight()).toBe(true);
  });

  it("stays dark when the stored choice cannot be read", async () => {
    const theme = create(throwError(() => new Error("down")));
    await settle();
    expect(theme.choice()).toBe(ThemeChoice.DARK);
    expect(handleError).toHaveBeenCalledTimes(1);
  });

  it("puts the previous choice back when storing fails", async () => {
    const theme = create(of({ theme: ThemeChoice.DARK }), () =>
      throwError(() => new Error("down")),
    );
    await theme.toggle();
    expect(theme.choice()).toBe(ThemeChoice.DARK);
    expect(isLight()).toBe(false);
    expect(handleError).toHaveBeenCalledTimes(1);
  });
});
