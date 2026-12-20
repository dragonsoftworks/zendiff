import { TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { ConnectionsService } from "../../api";
import { ConnectionSwitcher } from "./connection-switcher";
import { SyncStatus } from "./sync-status";
import { signal } from "@angular/core";

describe("ConnectionSwitcher", () => {
  function setup() {
    const connectionsList = vi.fn(() =>
      of([
        { id: "a", name: "Work", active: false },
        { id: "b", name: "Home", active: true },
      ]),
    );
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

  it("lists connections and marks the active one", async () => {
    const { switcher } = setup();
    await Promise.resolve();
    expect(switcher.items()).toEqual([
      { id: "a", name: "Work", active: false },
      { id: "b", name: "Home", active: true },
    ]);
    expect(switcher.activeName()).toBe("Home");
  });

  it("activates, then reloads the list without a second page refresh", async () => {
    const { switcher, connectionsActivate, connectionsList, refresh } = setup();
    await switcher.activate("a");
    expect(connectionsActivate).toHaveBeenCalledWith("a");
    expect(refresh).not.toHaveBeenCalled();
    TestBed.tick();
    expect(connectionsList.mock.calls.length).toBeGreaterThan(1);
  });
});
