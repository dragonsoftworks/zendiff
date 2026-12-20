import { ApplicationRef, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { of, throwError } from "rxjs";
import type { Observable } from "rxjs";
import { ConnectionsService } from "../../api";
import { ConnectionSwitcher } from "./connection-switcher";
import { SyncStatus } from "./sync-status";

function setup(
  listFn: () => Observable<
    { id: string; name: string; active: boolean }[]
  > = () =>
    of([
      { id: "a", name: "Work", active: false },
      { id: "b", name: "Home", active: true },
    ]),
) {
  const connectionsList = vi.fn(listFn);
  const connectionsActivate = vi.fn(() => of({}));
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ConnectionsService,
        useValue: { connectionsList, connectionsActivate },
      },
    ],
  });
  const refresh = vi.fn();
  TestBed.inject(SyncStatus).setSource({
    loadedAt: signal(undefined),
    refresh,
  });
  const switcher = TestBed.inject(ConnectionSwitcher);
  TestBed.tick();
  return { switcher, connectionsActivate, connectionsList, refresh };
}

describe("ConnectionSwitcher", () => {
  it("lists connections and marks the active one", async () => {
    const { switcher } = setup();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(switcher.items()).toEqual([
      { id: "a", name: "Work", active: false },
      { id: "b", name: "Home", active: true },
    ]);
    expect(switcher.activeName()).toBe("Home");
    expect(switcher.activeId()).toBe("b");
  });

  it("activates, then reloads the list without a second page refresh", async () => {
    const { switcher, connectionsActivate, connectionsList, refresh } = setup();
    await switcher.activate("a");
    expect(connectionsActivate).toHaveBeenCalledWith("a");
    expect(refresh).not.toHaveBeenCalled();
    TestBed.tick();
    expect(connectionsList).toHaveBeenCalledTimes(2);
  });

  it("reloads the connections list on demand and increments revision", async () => {
    const { switcher, connectionsList } = setup();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(connectionsList).toHaveBeenCalledTimes(1);
    expect(switcher.revision()).toBe(0);
    switcher.reload();
    TestBed.tick();
    expect(connectionsList).toHaveBeenCalledTimes(2);
    expect(switcher.revision()).toBe(1);
  });

  it("exposes error, empty items and undefined activeConnection when connectionsList fails", async () => {
    const { switcher } = setup(() => throwError(() => new Error("boom")));
    await TestBed.inject(ApplicationRef).whenStable();
    expect(switcher.items()).toEqual([]);
    expect(switcher.activeName()).toBe("");
    expect(switcher.activeId()).toBeUndefined();
    expect(switcher.activeConnection()).toBeUndefined();
    expect(switcher.error()?.message).toBe("boom");
  });
});
