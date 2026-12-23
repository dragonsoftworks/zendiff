import { Location } from "@angular/common";
import { signal } from "@angular/core";
import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { Router } from "@angular/router";
import { of } from "rxjs";
import type { Mock } from "vitest";
import { TopBar } from "../../../core/shell/top-bar";
import { AppError } from "../../../shared/util/app-error";
import type { ConnectionResponse } from "../data/connections.facade";
import { ConnectionsFacade } from "../data/connections.facade";
import { ConnectionFormPage } from "./connection-form.page";
import {
  gitProviderResponse,
  hostElement,
  savedConnection,
  settleForm,
  typeIn,
} from "./connection-form.testing";

const saved = savedConnection({
  name: "Contoso / Platform",
  serverUrl: "https://dev.azure.com/contoso",
  project: "Platform",
});
const gitProvider = gitProviderResponse({
  serverUrlExamples: [
    "https://host.example.com/org",
    "https://onprem.example.com/org",
  ],
  requiredScopes: ["Repo (Read & Write)"],
});

interface EditSetup {
  fixture: ComponentFixture<ConnectionFormPage>;
  el: HTMLElement;
  facade: {
    list: Mock;
    get: Mock;
    update: Mock<
      (id: string, body: Record<string, unknown>) => Promise<unknown>
    >;
    remove: Mock<(id: string) => Promise<void>>;
  };
  router: { navigate: ReturnType<typeof vi.fn> };
  dialog: { open: ReturnType<typeof vi.fn> };
  location: { back: ReturnType<typeof vi.fn> };
}

async function settle(s: EditSetup): Promise<void> {
  await settleForm(s.fixture);
}

async function setup(
  opts: {
    id?: string;
    others?: ConnectionResponse[];
    confirm?: boolean;
    navigationId?: number;
    get?: () => Promise<ConnectionResponse>;
  } = {},
): Promise<EditSetup> {
  const facade = {
    providers: signal([gitProvider]),
    providersError: signal<AppError | undefined>(undefined),
    list: vi.fn(() => Promise.resolve(opts.others ?? [saved])),
    get: vi.fn(opts.get ?? (() => Promise.resolve(saved))),
    update: vi.fn(() => Promise.resolve(saved)),
    remove: vi.fn(() => Promise.resolve()),
  };
  const router = { navigate: vi.fn(() => Promise.resolve(true)) };
  const dialog = {
    open: vi.fn(() => ({ afterClosed: () => of(opts.confirm ?? true) })),
  };
  const location = {
    back: vi.fn(),
    getState: () => ({ navigationId: opts.navigationId ?? 2 }),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: ConnectionsFacade, useValue: facade },
      { provide: Router, useValue: router },
      { provide: MatDialog, useValue: dialog },
      { provide: Location, useValue: location },
    ],
  });
  const fixture = TestBed.createComponent(ConnectionFormPage);
  if (opts.id) fixture.componentRef.setInput("id", opts.id);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  const s: EditSetup = {
    fixture,
    el: hostElement(fixture),
    facade,
    router,
    dialog,
    location,
  };
  await settle(s);
  return s;
}

const submit = async (s: EditSetup) => {
  const before = s.facade.update.mock.results.length;
  s.el.querySelector<HTMLButtonElement>("button.save")!.click();
  const updated = s.facade.update.mock.results[before]?.value;
  await updated?.catch(() => undefined);
  await settle(s);
};

const clickDelete = async (s: EditSetup) => {
  const beforeRemove = s.facade.remove.mock.results.length;
  const beforeList = s.facade.list.mock.results.length;
  s.el.querySelector<HTMLButtonElement>("button.delete")!.click();
  const removed = s.facade.remove.mock.results[beforeRemove]?.value;
  await removed?.catch(() => undefined);
  await settle(s);
  const listed = s.facade.list.mock.results[beforeList]?.value;
  await listed?.catch(() => undefined);
  await settle(s);
};

afterEach(() => document.body.replaceChildren());

describe("ConnectionFormPage edit", () => {
  it("fills the fields, leaves the token empty and sends no token when kept empty", async () => {
    const s = await setup({ id: "c1" });
    expect(s.el.querySelector("h1")?.textContent).toBe("Edit connection");
    expect(s.el.querySelector<HTMLInputElement>("#cf-token")!.value).toBe("");
    expect(
      s.el
        .querySelector("#cf-token")
        ?.closest("mat-form-field")
        ?.querySelector("mat-hint")?.textContent,
    ).toContain("Stored in the system keychain. Leave empty to keep it.");
    expect(s.el.querySelector<HTMLInputElement>("#cf-project")!.value).toBe(
      "Platform",
    );
    await submit(s);
    const [id, request] = s.facade.update.mock.calls[0]!;
    expect(id).toBe("c1");
    expect(request).not.toHaveProperty("token");
    expect(request).not.toHaveProperty("version");
  });

  it("sends a newly typed token and omits blank name", async () => {
    const s = await setup({ id: "c1" });
    typeIn(s.el, "#cf-token", "fresh");
    typeIn(s.el, "#cf-name", "   ");
    await submit(s);
    const req = s.facade.update.mock.calls[0]?.[1];
    expect(req).toMatchObject({ token: "fresh" });
    expect(req).not.toHaveProperty("name");
  });
});

describe("ConnectionFormPage edit loading", () => {
  const disabled = (s: EditSetup, sel: string) =>
    s.el.querySelector(sel)?.getAttribute("aria-disabled") === "true";

  it("keeps Save and Delete disabled until the connection has loaded", async () => {
    let resolve: (c: ConnectionResponse) => void = () => undefined;
    const s = await setup({
      id: "c1",
      get: () =>
        new Promise<ConnectionResponse>((r) => {
          resolve = r;
        }),
    });
    expect(disabled(s, "button.save")).toBe(true);
    expect(disabled(s, "button.delete")).toBe(true);
    resolve(saved);
    await settle(s);
    expect(disabled(s, "button.save")).toBe(false);
    expect(disabled(s, "button.delete")).toBe(false);
  });

  it("blocks submit after the edit load failed instead of creating a connection", async () => {
    const s = await setup({
      id: "c1",
      get: () =>
        Promise.reject(new AppError(500, "network.unreachable", "raw")),
    });
    expect(disabled(s, "button.save")).toBe(true);
    s.el
      .querySelector<HTMLFormElement>("form")!
      .dispatchEvent(new Event("submit"));
    await settle(s);
    expect(s.facade.update).not.toHaveBeenCalled();
    expect(s.facade).not.toHaveProperty("create");
    expect(s.router.navigate).not.toHaveBeenCalled();
  });
});

describe("ConnectionFormPage delete", () => {
  it("keeps the connection when Cancel is chosen", async () => {
    const s = await setup({ id: "c1", confirm: false });
    await clickDelete(s);
    expect(s.dialog.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({
          kind: "danger",
          title: "Delete “Contoso / Platform”?",
          message: "Its token is removed from the keychain.",
          confirmLabel: "Delete",
        }),
      }),
    );
    expect(s.facade.remove).not.toHaveBeenCalled();
  });

  it("removes it and goes to the inbox while others remain", async () => {
    const s = await setup({ id: "c1" });
    s.facade.list.mockResolvedValue([{ ...saved, id: "c2" }]);
    await clickDelete(s);
    expect(s.facade.remove).toHaveBeenCalledWith("c1");
    expect(s.router.navigate).toHaveBeenCalledWith(["/inbox"]);
  });

  it("goes to welcome when removing the last connection", async () => {
    const s = await setup({ id: "c1" });
    s.facade.list.mockResolvedValue([]);
    await clickDelete(s);
    expect(s.router.navigate).toHaveBeenCalledWith(["/welcome"]);
  });

  it("shows delete and load failures via app-error-message", async () => {
    const s = await setup({ id: "c1" });
    s.facade.remove.mockRejectedValue(
      new AppError(409, "edit.conflict", "raw conflict"),
    );
    await clickDelete(s);
    expect(s.el.querySelector("app-error-message")?.textContent?.trim()).toBe(
      "Someone else changed this. Reload to see it.",
    );

    s.facade.get.mockRejectedValue(
      new AppError(500, "network.unreachable", "raw unreachable"),
    );
    const beforeList = s.facade.list.mock.results.length;
    const beforeGet = s.facade.get.mock.results.length;
    s.fixture.componentRef.setInput("id", "c2");
    await settle(s);
    const listed = s.facade.list.mock.results[beforeList]?.value;
    await listed?.catch(() => undefined);
    await settle(s);
    const fetched = s.facade.get.mock.results[beforeGet]?.value;
    await fetched?.catch(() => undefined);
    await settle(s);
    expect(s.el.querySelector("app-error-message")?.textContent?.trim()).toBe(
      "Can't reach the local backend.",
    );
  });
});

describe("ConnectionFormPage keys and top bar", () => {
  it("Esc and Cancel go back; Esc is ignored when a control already handled it", async () => {
    const s = await setup();
    const input = s.el.querySelector<HTMLElement>("#cf-url")!;
    input.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(s.location.back).toHaveBeenCalledTimes(1);
    const handled = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    handled.preventDefault();
    input.dispatchEvent(handled);
    expect(s.location.back).toHaveBeenCalledTimes(1);
    s.el.querySelector<HTMLButtonElement>("button.cancel")!.click();
    expect(s.location.back).toHaveBeenCalledTimes(2);
  });

  it("navigates to / on Cancel when there is no prior history entry", async () => {
    const s = await setup({ navigationId: 1 });
    s.el.querySelector<HTMLButtonElement>("button.cancel")!.click();
    expect(s.location.back).not.toHaveBeenCalled();
    expect(s.router.navigate).toHaveBeenCalledWith(["/"]);
  });

  it("keeps the connection switcher menu, not a fixed label, and restores the bar on destroy", async () => {
    const s = await setup();
    expect(TestBed.inject(TopBar).bare()).toBe(false);
    TestBed.inject(TopBar).setBare(true);
    s.fixture.destroy();
    expect(TestBed.inject(TopBar).bare()).toBe(false);
  });

  it("switches the top bar to bare when there are no connections", async () => {
    await setup({ others: [] });
    expect(TestBed.inject(TopBar).bare()).toBe(true);
  });
});

describe("ConnectionFormPage route reuse", () => {
  it("drops a stale response and resets the form when the next load fails", async () => {
    const s = await setup({ id: "c1" });
    let late: (c: ConnectionResponse) => void = () => undefined;
    s.facade.get.mockReturnValueOnce(
      new Promise<ConnectionResponse>((r) => (late = r)),
    );
    s.fixture.componentRef.setInput("id", "c2");
    await settle(s);
    s.facade.get.mockRejectedValueOnce(
      new AppError(404, "connections.not-found", "gone"),
    );
    s.fixture.componentRef.setInput("id", "c3");
    await settle(s);
    const stale = { ...saved, id: "c2", project: "Stale" };
    late(stale);
    await settle(s);
    expect(s.el.querySelector<HTMLInputElement>("#cf-project")!.value).toBe("");
    expect(s.el.querySelector("app-error-message")).not.toBeNull();
    s.el.querySelector<HTMLButtonElement>("button.delete")!.click();
    await settle(s);
    expect(s.dialog.open).not.toHaveBeenCalled();
  });
});
