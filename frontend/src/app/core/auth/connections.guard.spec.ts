import { TestBed } from "@angular/core/testing";
import type { Route } from "@angular/router";
import { Router, UrlSegment } from "@angular/router";
import { of, throwError } from "rxjs";
import { ConnectionsService } from "../../api";
import { ConnectionSwitcher } from "../connections/connection-switcher";
import {
  firstRunConnectionGuard,
  noConnectionGuard,
} from "./connections.guard";

// TestBed only supplies the injector; both collaborators are stubs.
function setup(list: () => unknown) {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: Router,
        useValue: { createUrlTree: vi.fn((commands: string[]) => commands[0]) },
      },
      {
        provide: ConnectionsService,
        useValue: { connectionsList: list, connectionsProviders: () => of([]) },
      },
    ],
  });
}
const home = (segments: UrlSegment[] = []) =>
  TestBed.runInInjectionContext(() =>
    firstRunConnectionGuard({} as Route, segments, undefined as never),
  );
const welcome = () =>
  TestBed.runInInjectionContext(() =>
    noConnectionGuard({} as Route, [], undefined as never),
  );

describe("connections guards", () => {
  it("home opens welcome when there is no connection", async () => {
    setup(() => of([]));
    expect(await home()).toBe("/welcome");
  });

  it("home allows connections/new when there is no connection", async () => {
    const list = vi.fn(() => of([]));
    setup(list);
    expect(
      await home([
        new UrlSegment("connections", {}),
        new UrlSegment("new", {}),
      ]),
    ).toBe(true);
    expect(
      await home([
        new UrlSegment("connections", {}),
        new UrlSegment("new", {}),
        new UrlSegment("extra", {}),
      ]),
    ).toBe("/welcome");
  });

  it("the / redirect, /review and the top bar menu share one list request", async () => {
    const list = vi.fn(() => of([{ id: "c1", active: true }]));
    setup(list);
    const switcher = TestBed.inject(ConnectionSwitcher);
    TestBed.tick();
    expect(await home()).toBe(true);
    expect(await home()).toBe(true);
    expect(await welcome()).toBe("/inbox");
    await switcher.list();
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("home stays when a connection exists", async () => {
    setup(() => of([{ id: "c1" }]));
    expect(await home()).toBe(true);
  });

  it("home stays when the connection call fails", async () => {
    setup(() => throwError(() => new Error("boom")));
    expect(await home()).toBe(true);
  });

  it("welcome matches when the connection call fails", async () => {
    setup(() => throwError(() => new Error("boom")));
    expect(await welcome()).toBe(true);
  });

  it("welcome shows only without a connection", async () => {
    setup(() => of([]));
    expect(await welcome()).toBe(true);
  });

  it("welcome never shows when a connection exists", async () => {
    setup(() => of([{ id: "c1" }]));
    expect(await welcome()).toBe("/inbox");
  });
});
