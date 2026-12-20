import { TestBed } from "@angular/core/testing";
import type { ActivatedRouteSnapshot, Route } from "@angular/router";
import { Router } from "@angular/router";
import { of, throwError } from "rxjs";
import { ConnectionsService } from "../../api";
import { homeGuard, noConnectionGuard } from "./connections.guard";

// TestBed only supplies the injector; both collaborators are stubs.
function setup(list: () => unknown) {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: Router,
        useValue: { createUrlTree: vi.fn((commands: string[]) => commands[0]) },
      },
      { provide: ConnectionsService, useValue: { connectionsList: list } },
    ],
  });
}
const home = () =>
  TestBed.runInInjectionContext(() =>
    homeGuard({} as Route, [], undefined as never),
  );
const welcome = () =>
  TestBed.runInInjectionContext(() =>
    noConnectionGuard({} as ActivatedRouteSnapshot, undefined as never),
  );

describe("connections guards", () => {
  it("home opens welcome when there is no connection", async () => {
    setup(() => of([]));
    expect(await home()).toBe("/welcome");
  });

  it("home stays when a connection exists or the call fails", async () => {
    setup(() => of([{ id: "c1" }]));
    expect(await home()).toBe(true);
    TestBed.resetTestingModule();
    setup(() => throwError(() => new Error("boom")));
    expect(await home()).toBe(true);
  });

  it("welcome shows only without a connection", async () => {
    setup(() => of([]));
    expect(await welcome()).toBe(true);
  });

  it("welcome never shows when a connection exists", async () => {
    setup(() => of([{ id: "c1" }]));
    expect(await welcome()).toBe("/review");
  });
});
