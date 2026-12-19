import { TestBed } from "@angular/core/testing";
import type { Route } from "@angular/router";
import { Router } from "@angular/router";
import { of } from "rxjs";
import { SettingsService } from "../../api";
import { firstRunGuard } from "./first-run.guard";

// TestBed only supplies the injector; both collaborators are stubs.
function run(complete: boolean) {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: Router,
        useValue: { createUrlTree: vi.fn(() => "/settings") },
      },
      {
        provide: SettingsService,
        useValue: { settingsStatus: () => of({ complete, settings: [] }) },
      },
    ],
  });
  return TestBed.runInInjectionContext(() =>
    firstRunGuard({} as Route, [], undefined as never),
  );
}

describe("firstRunGuard", () => {
  it("lets the user in when setup is complete", async () => {
    expect(await run(true)).toBe(true);
  });

  it("redirects to /settings until setup is complete", async () => {
    expect(await run(false)).toBe("/settings");
  });
});
