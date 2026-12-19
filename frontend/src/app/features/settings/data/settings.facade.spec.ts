import { TestBed } from "@angular/core/testing";
import { of, throwError } from "rxjs";
import { SettingsService } from "../../../api";
import { AppError } from "../../../shared/util/app-error";
import { SettingsFacade } from "./settings.facade";

function facadeWith(status: () => unknown) {
  TestBed.configureTestingModule({
    providers: [
      { provide: SettingsService, useValue: { settingsStatus: status } },
    ],
  });
  return TestBed.inject(SettingsFacade);
}

describe("SettingsFacade", () => {
  it("exposes the settings status", async () => {
    const setting = { key: "api.key", required: true, set: true, works: true };
    const facade = facadeWith(() =>
      of({ complete: true, settings: [setting] }),
    );
    await vi.waitFor(() => expect(facade.loading()).toBe(false));
    expect(facade.complete()).toBe(true);
    expect(facade.settings()).toEqual([setting]);
  });

  it("exposes a failure as an AppError", async () => {
    const facade = facadeWith(() =>
      throwError(() => new AppError(500, "http.500", "Boom")),
    );
    await vi.waitFor(() => expect(facade.error()?.code).toBe("http.500"));
    expect(facade.settings()).toEqual([]);
  });
});
