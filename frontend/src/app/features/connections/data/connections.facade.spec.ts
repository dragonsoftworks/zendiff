import { ProviderKind } from "../../../api/model/providerKind";
import { ApplicationRef } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { of, throwError } from "rxjs";
import { ConnectionsService } from "../../../api";
import type { ConnectionResponse } from "./connections.facade";
import { ConnectionSavedError, ConnectionsFacade } from "./connections.facade";
import connectionsGet from "../../../../testing/recorded/connectionsGet.json";
import { recorded } from "../../../../testing/recorded.testing";

const base: ConnectionResponse = {
  ...recorded<ConnectionResponse>(connectionsGet),
  id: "c1",
  name: "n",
  serverUrl: "https://dev.azure.com/o",
  project: "p",
  active: false,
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

describe("ConnectionsFacade mutations", () => {
  it("activates a created connection that is not active yet", async () => {
    const activate = vi.fn(() => of({ ...base, active: true }));
    const f = facade({
      connectionsCreate: () => of(base),
      connectionsActivate: activate,
    });
    const result = await f.create({
      providerKind: ProviderKind.azure_devops,
      serverUrl: base.serverUrl,
      project: "p",
      token: "t",
    });
    expect(activate).toHaveBeenCalledWith("c1");
    expect(result.active).toBe(true);
  });

  it("does not activate a created connection that is already active", async () => {
    const activate = vi.fn();
    const f = facade({
      connectionsCreate: () => of({ ...base, active: true }),
      connectionsActivate: activate,
    });
    const result = await f.create({
      providerKind: ProviderKind.azure_devops,
      serverUrl: base.serverUrl,
      project: "p",
      token: "t",
    });
    expect(activate).not.toHaveBeenCalled();
    expect(result.active).toBe(true);
  });
});

describe("ConnectionsFacade update activation", () => {
  it("activates an updated connection that is not active yet", async () => {
    const activate = vi.fn(() => of({ ...base, active: true }));
    const f = facade({
      connectionsUpdate: () => of(base),
      connectionsActivate: activate,
    });
    const result = await f.update("c1", {
      providerKind: ProviderKind.azure_devops,
      serverUrl: base.serverUrl,
      project: "p",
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
      providerKind: ProviderKind.azure_devops,
      serverUrl: base.serverUrl,
      project: "p",
    });
    expect(activate).not.toHaveBeenCalled();
  });
});

describe("ConnectionsFacade providers and errors", () => {
  it("lists the providers the backend ships", () => {
    const f = facade({
      connectionsProviders: () =>
        of([{ kind: ProviderKind.azure_devops, displayName: "Azure DevOps" }]),
    });
    TestBed.tick();
    expect(f.providers()).toEqual([
      { kind: ProviderKind.azure_devops, displayName: "Azure DevOps" },
    ]);
  });

  it("exposes listError and providersError when resource calls fail", async () => {
    const f = facade({
      connectionsList: () => throwError(() => new Error("list failed")),
      connectionsProviders: () =>
        throwError(() => new Error("providers failed")),
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.rows()).toEqual([]);
    expect(f.providers()).toEqual([]);
    expect(f.loading()).toBe(false);
    expect(f.listError()?.message).toBe("list failed");
    expect(f.providersError()?.message).toBe("providers failed");
  });
});

describe("ConnectionsFacade rows", () => {
  it("gets and lists connections directly", async () => {
    const connectionsGet = vi.fn(() => of(base));
    const connectionsList = vi.fn(() => of([base]));
    const f = facade({ connectionsGet, connectionsList });
    expect(await f.get("c1")).toEqual(base);
    expect(connectionsGet).toHaveBeenCalledWith("c1");
    expect(await f.list()).toEqual([base]);
  });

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
    const f = facade({ connectionsList });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(f.rows()).toEqual([
      { id: "a", name: "Work", detail: "https://dev.azure.com/acme · Core" },
    ]);
  });
});

describe("ConnectionsFacade create without activation", () => {
  it("reports the saved connection when activation fails", async () => {
    const failure = new Error("activate failed");
    const f = facade({
      connectionsCreate: () => of(base),
      connectionsActivate: () => throwError(() => failure),
    });
    const error: unknown = await f
      .create({
        providerKind: ProviderKind.azure_devops,
        serverUrl: base.serverUrl,
        project: "p",
        token: "t",
      })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConnectionSavedError);
    expect(error).toMatchObject({ connection: base, reason: failure });
  });
});

describe("ConnectionsFacade projects", () => {
  it("posts the request and returns the projects", async () => {
    const projects = vi.fn(() => of([{ id: "1", name: "Api" }]));
    const f = facade({ connectionsProjects: projects });
    const request = {
      providerKind: ProviderKind.azure_devops,
      serverUrl: base.serverUrl,
      token: "t",
    };
    expect(await f.projects(request)).toEqual([{ id: "1", name: "Api" }]);
    expect(projects).toHaveBeenCalledWith(request);
  });
});
