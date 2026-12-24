import { ErrorHandler } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { Observable } from "rxjs";
import { Subject, of, throwError } from "rxjs";
import { SettingsService, ThemeChoice } from "../../api";
import type { PreferencesResponse } from "../../api";
import { recorded } from "../../../testing/recorded.testing";
import settingsGetRecording from "../../../testing/recorded/settingsGet.json";
import { DswThemeChoice } from "../../shared/dsw/theme-switch/theme-switch.component";
import { Theme } from "./theme";

const DARK: PreferencesResponse =
  recorded<PreferencesResponse>(settingsGetRecording);
const LIGHT: PreferencesResponse = {
  ...recorded<PreferencesResponse>(settingsGetRecording),
  theme: ThemeChoice.LIGHT,
};

/** One explicit class at a time: light xor dark. */
const isLight = () => {
  const root = document.documentElement.classList;
  expect(root.contains("light")).toBe(!root.contains("dark"));
  return root.contains("light");
};

const handleError = vi.fn();

type PutPreferences = (request: {
  theme: ThemeChoice;
}) => Observable<PreferencesResponse>;

function create(
  stored: Observable<PreferencesResponse>,
  put: PutPreferences = () => of(DARK),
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
  vi.unstubAllGlobals();
  document.documentElement.classList.remove("light", "dark");
});

describe("Theme", () => {
  it("starts dark and applies the stored choice when it arrives", async () => {
    const stored = new Subject<PreferencesResponse>();
    create(stored);
    expect(isLight()).toBe(false);

    stored.next(LIGHT);
    await settle();

    expect(isLight()).toBe(true);
  });

  it("flips between light and dark and stores each pick", async () => {
    const put = vi.fn((request: { theme: ThemeChoice }) =>
      of({ ...DARK, theme: request.theme }),
    );
    const theme = create(of(DARK), put);

    await theme.set(DswThemeChoice.Light);
    expect(isLight()).toBe(true);
    expect(put).toHaveBeenLastCalledWith({ theme: "LIGHT" });

    await theme.set(DswThemeChoice.Dark);
    expect(isLight()).toBe(false);
    expect(put).toHaveBeenLastCalledWith({ theme: "DARK" });
  });

  it("keeps a pick made before the stored choice arrives", async () => {
    const stored = new Subject<PreferencesResponse>();
    const theme = create(stored);
    await theme.set(DswThemeChoice.Light);

    stored.next(DARK);
    await settle();

    expect(theme.choice()).toBe(DswThemeChoice.Light);
    expect(isLight()).toBe(true);
  });

  it("stays dark when the stored choice cannot be read", async () => {
    const theme = create(throwError(() => new Error("down")));
    await settle();
    expect(theme.choice()).toBe(DswThemeChoice.Dark);
    expect(handleError).toHaveBeenCalledTimes(1);
  });

  it("puts the previous choice back when storing fails", async () => {
    const theme = create(of(DARK), () => throwError(() => new Error("down")));
    await theme.set(DswThemeChoice.Light);
    expect(theme.choice()).toBe(DswThemeChoice.Dark);
    expect(isLight()).toBe(false);
    expect(handleError).toHaveBeenCalledTimes(1);
  });

  it("follows the system scheme while the system choice is set", async () => {
    const query = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal("matchMedia", () => query);
    const theme = create(of(DARK));

    await theme.set(DswThemeChoice.System);
    expect(isLight()).toBe(true);
    expect(theme.choice()).toBe(DswThemeChoice.System);

    query.matches = true;
    query.dispatchEvent(Object.assign(new Event("change"), { matches: true }));
    expect(isLight()).toBe(false);
  });
});
