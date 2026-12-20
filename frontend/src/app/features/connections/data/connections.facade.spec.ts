import { TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { ConnectionsService } from "../../../api";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import type { ConnectionResponse } from "./connections.facade";
import { ConnectionsFacade } from "./connections.facade";

const base: ConnectionResponse = {
  id: "c1",
  name: "n",
  providerKind: "azuredevops",
  serverUrl: "https://dev.azure.com/o",
  project: "p",
  secretSet: true,
  active: false,
  version: 1,
};

function facade(api: Record<string, unknown>): ConnectionsFacade {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ConnectionsService,
        useValue: { connectionsProviders: () => of([]), ...api },
      },
    ],
  });
  return TestBed.inject(ConnectionsFacade);
}

describe("ConnectionsFacade", () => {
  it("refreshes the switcher menu after a save and a delete", async () => {
    const reload = vi.fn();
    TestBed.overrideProvider(ConnectionSwitcher, { useValue: { reload } });
    const f = facade({
      connectionsList: () => of([]),
      connectionsUpdate: () => of({ ...base, active: true }),
      connectionsDelete: () => of(undefined),
    });
    await f.update("c1", {
      providerKind: "azuredevops",
      name: "n",
      serverUrl: base.serverUrl,
      project: "p",
      version: 1,
    });
    await f.remove("c1");
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("activates a created connection that is not active yet", async () => {
    const activate = vi.fn(() => of({ ...base, active: true }));
    const f = facade({
      connectionsCreate: () => of(base),
      connectionsActivate: activate,
    });
    const result = await f.create({
      providerKind: "azuredevops",
      serverUrl: base.serverUrl,
      project: "p",
      token: "t",
    });
    expect(activate).toHaveBeenCalledWith("c1");
    expect(result.active).toBe(true);
  });

  it("does not activate again when the saved connection is already active", async () => {
    const activate = vi.fn();
    const f = facade({
      connectionsUpdate: () => of({ ...base, active: true }),
      connectionsActivate: activate,
    });
    await f.update("c1", {
      providerKind: "azuredevops",
      serverUrl: base.serverUrl,
      project: "p",
      version: 1,
    });
    expect(activate).not.toHaveBeenCalled();
  });

  it("lists the providers the backend ships", () => {
    const f = facade({
      connectionsProviders: () =>
        of([{ kind: "azuredevops", displayName: "Azure DevOps" }]),
    });
    TestBed.tick();
    expect(f.providers()).toEqual([
      { kind: "azuredevops", displayName: "Azure DevOps" },
    ]);
  });
});

describe("ConnectionsFacade rows", () => {
  it("lists rows with server URL and project", async () => {
    const connectionsList = vi.fn(() =>
      of([
        {
          id: "a",
          name: "Work",
          serverUrl: "https://dev.azure.com/acme",
          project: "Core",
        },
      ]),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: ConnectionsService, useValue: { connectionsList } },
      ],
    });
    const facade = TestBed.inject(ConnectionsFacade);
    TestBed.tick();
    await Promise.resolve();
    expect(facade.rows()).toEqual([
      { id: "a", name: "Work", detail: "https://dev.azure.com/acme · Core" },
    ]);
  });
});
