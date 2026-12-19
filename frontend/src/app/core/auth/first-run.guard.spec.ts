import { TestBed } from "@angular/core/testing";
import type { Route } from "@angular/router";
import { Router } from "@angular/router";
import { of, throwError } from "rxjs";
import { SettingsService } from "../../api";
import { firstRunGuard } from "./first-run.guard";

// TestBed only supplies the injector; both collaborators are stubs.
function run(status: () => unknown) {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: Router,
        useValue: { createUrlTree: vi.fn(() => "/settings") },
      },
      {
        provide: SettingsService,
        useValue: { settingsStatus: status },
      },
    ],
  });
  return TestBed.runInInjectionContext(() =>
    firstRunGuard({} as Route, [], undefined as never),
  );
}

describe("firstRunGuard", () => {
  it("lets the user in when setup is complete", async () => {
    expect(await run(() => of({ complete: true, settings: [] }))).toBe(true);
  });

  it("redirects to /settings until setup is complete", async () => {
    expect(await run(() => of({ complete: false, settings: [] }))).toBe(
      "/settings",
    );
  });

  it("redirects to /settings when the status call fails", async () => {
    expect(await run(() => throwError(() => new Error("boom")))).toBe(
      "/settings",
    );
  });
});
