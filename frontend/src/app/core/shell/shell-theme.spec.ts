import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { of } from "rxjs";
import { SettingsService, ThemeChoice } from "../../api";
import { found, host } from "../../shared/util/dom.testing";
import { ConnectionSwitcher } from "../connections/connection-switcher";
import { shellSwitcherStub } from "../connections/connection-switcher.testing";
import { ShellComponent } from "./shell.component";

describe("ShellComponent theme switch", () => {
  afterEach(() => document.documentElement.classList.remove("light", "dark"));

  it("flips to light on one click and stores it", () => {
    const put = vi.fn(() => of({ theme: ThemeChoice.LIGHT }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConnectionSwitcher, useValue: shellSwitcherStub() },
        {
          provide: SettingsService,
          useValue: {
            settingsGet: () => of({ theme: ThemeChoice.DARK }),
            settingsPut: put,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    const button = found(
      host(fixture),
      ".theme button.light",
      HTMLButtonElement,
    );
    button.click();
    fixture.detectChanges();

    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(put).toHaveBeenCalledWith({ theme: "LIGHT" });
  });
});
