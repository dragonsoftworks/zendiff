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

const saved: ConnectionResponse = {
  id: "c1",
  name: "Contoso / Platform",
  providerKind: "azuredevops",
  serverUrl: "https://dev.azure.com/contoso",
  project: "Platform",
  secretSet: true,
  active: true,
  version: 3,
};

function problem(code: string, field?: string, status = 422): AppError {
  return new AppError(
    status,
    code,
    code,
    field ? { [field]: [`server says ${code}`] } : {},
  );
}

interface Setup {
  fixture: ComponentFixture<ConnectionFormPage>;
  el: HTMLElement;
  facade: {
    providers: unknown;
    list: Mock;
    get: Mock;
    create: Mock;
    update: Mock;
    remove: Mock;
  };
  router: { navigate: ReturnType<typeof vi.fn> };
  dialog: { open: ReturnType<typeof vi.fn> };
  location: { back: ReturnType<typeof vi.fn>; getState: () => unknown };
}

async function setup(
  options: {
    id?: string;
    others?: ConnectionResponse[];
    confirm?: boolean;
  } = {},
): Promise<Setup> {
  const facade = {
    providers: signal([{ kind: "azuredevops", displayName: "Azure DevOps" }]),
    list: vi.fn(() => Promise.resolve(options.others ?? [saved])),
    get: vi.fn(() => Promise.resolve(saved)),
    create: vi.fn(() => Promise.resolve(saved)),
    update: vi.fn(() => Promise.resolve(saved)),
    remove: vi.fn(() => Promise.resolve()),
  };
  const router = { navigate: vi.fn(() => Promise.resolve(true)) };
  const dialog = {
    open: vi.fn(() => ({ afterClosed: () => of(options.confirm ?? true) })),
  };
  const location = { back: vi.fn(), getState: () => ({ navigationId: 2 }) };
  TestBed.configureTestingModule({
    providers: [
      { provide: ConnectionsFacade, useValue: facade },
      { provide: Router, useValue: router },
      { provide: MatDialog, useValue: dialog },
      { provide: Location, useValue: location },
    ],
  });
  const fixture = TestBed.createComponent(ConnectionFormPage);
  if (options.id) fixture.componentRef.setInput("id", options.id);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
  return {
    fixture,
    el: fixture.nativeElement as HTMLElement,
    facade,
    router,
    dialog,
    location,
  };
}

async function settle(s: Setup): Promise<void> {
  await s.fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  s.fixture.detectChanges();
}

function type(el: HTMLElement, selector: string, value: string): void {
  const input = el.querySelector(selector) as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event("input"));
}

function fill(el: HTMLElement): void {
  type(el, "#cf-url", "https://dev.azure.com/contoso");
  type(el, "#cf-project", "Platform");
  type(el, "#cf-token", "secret");
}

async function submit(s: Setup): Promise<void> {
  (s.el.querySelector("button.save") as HTMLButtonElement).click();
  await settle(s);
  s.fixture.detectChanges();
}

function errorOf(el: HTMLElement, id: string): string {
  const field = el.querySelector(`#${id}`)?.closest("mat-form-field");
  return (field?.querySelector("mat-error")?.textContent ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

afterEach(() => document.body.replaceChildren());

describe("ConnectionFormPage", () => {
  it("shows Add connection with Test and save, Cancel and no Delete", async () => {
    const s = await setup({ others: [] });
    expect(s.el.querySelector("h1")?.textContent).toBe("Add connection");
    expect(s.el.querySelector("button.save")?.textContent?.trim()).toBe(
      "Test and save",
    );
    expect(s.el.querySelector("button.delete")).toBeNull();
    expect(
      (s.el.querySelector("#cf-provider") as HTMLElement).textContent,
    ).toContain("Azure DevOps");
  });

  it("asks for the server URL, and rejects a malformed one, without calling the server", async () => {
    const s = await setup();
    await submit(s);
    expect(errorOf(s.el, "cf-url")).toBe("Enter the server URL");
    type(s.el, "#cf-url", "dev.azure.com");
    await submit(s);
    expect(errorOf(s.el, "cf-url")).toBe(
      "Enter a full URL starting with https://",
    );
    expect(s.facade.create).not.toHaveBeenCalled();
  });

  it("puts a rejected token at the token field and focuses it", async () => {
    const s = await setup();
    s.facade.create.mockRejectedValue(
      problem("connections.token-rejected", "token"),
    );
    fill(s.el);
    await submit(s);
    expect(errorOf(s.el, "cf-token")).toBe(
      "The token was rejected. It may be mistyped, expired or revoked.",
    );
    expect(document.activeElement?.id).toBe("cf-token");
    expect((s.el.querySelector("#cf-url") as HTMLInputElement).value).toBe(
      "https://dev.azure.com/contoso",
    );
  });

  it("puts a missing scope at the token field with a Create token link", async () => {
    const s = await setup();
    s.facade.create.mockRejectedValue(
      problem("connections.token-missing-scope", "token"),
    );
    fill(s.el);
    await submit(s);
    expect(errorOf(s.el, "cf-token")).toContain(
      "The token lacks Code (Read & Write).",
    );
    const link = s.el.querySelector("mat-error a") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe(
      "https://dev.azure.com/contoso/_usersSettings/tokens",
    );
  });
});

describe("ConnectionFormPage errors", () => {
  it("puts an unknown project at the project field", async () => {
    const s = await setup();
    s.facade.create.mockRejectedValue(
      problem("connections.project-not-found", "project"),
    );
    fill(s.el);
    await submit(s);
    expect(errorOf(s.el, "cf-project")).toBe(
      'No project "Platform" on this server.',
    );
    expect(document.activeElement?.id).toBe("cf-project");
  });
});

describe("ConnectionFormPage banners", () => {
  it("shows an unreachable server as a banner, not at a field", async () => {
    const s = await setup();
    s.facade.create.mockRejectedValue(
      problem("connections.unavailable", undefined, 502),
    );
    fill(s.el);
    await submit(s);
    expect(s.el.querySelector(".banner")?.textContent).toBe(
      "Can't reach dev.azure.com. Check the URL, your network or proxy.",
    );
    expect(s.el.querySelector("mat-error")).toBeNull();
  });

  it("shows an unavailable keychain as a banner", async () => {
    const s = await setup();
    s.facade.create.mockRejectedValue(
      problem("connections.keychain-unavailable", undefined, 502),
    );
    fill(s.el);
    await submit(s);
    expect(s.el.querySelector(".banner")?.textContent).toBe(
      "The system keychain is unavailable, and ZenDiff stores tokens only there.",
    );
  });

  it("disables the primary button and reads Testing… while testing", async () => {
    const s = await setup();
    let finish: (value: ConnectionResponse) => void = () => undefined;
    s.facade.create.mockReturnValue(
      new Promise<ConnectionResponse>((resolve) => (finish = resolve)),
    );
    fill(s.el);
    (s.el.querySelector("button.save") as HTMLButtonElement).click();
    s.fixture.detectChanges();
    const button = s.el.querySelector("button.save") as HTMLButtonElement;
    expect(button.textContent?.trim()).toBe("Testing…");
    expect(button.disabled).toBe(true);
    finish(saved);
    await settle(s);
    expect(s.router.navigate).toHaveBeenCalledWith(["/review"]);
  });

  it("saves and opens the inbox on success", async () => {
    const s = await setup();
    fill(s.el);
    await submit(s);
    expect(s.facade.create).toHaveBeenCalledWith({
      providerKind: "azuredevops",
      serverUrl: "https://dev.azure.com/contoso",
      project: "Platform",
      token: "secret",
    });
    expect(s.router.navigate).toHaveBeenCalledWith(["/review"]);
  });
});

describe("ConnectionFormPage edit and delete", () => {
  it("edit: fills the fields, leaves the token empty and sends no token when kept empty", async () => {
    const s = await setup({ id: "c1" });
    expect(s.el.querySelector("h1")?.textContent).toBe("Edit connection");
    expect((s.el.querySelector("#cf-token") as HTMLInputElement).value).toBe(
      "",
    );
    expect(
      s.el
        .querySelector("#cf-token")
        ?.closest("mat-form-field")
        ?.querySelector("mat-hint")?.textContent,
    ).toContain("Stored in the system keychain. Leave empty to keep it.");
    expect((s.el.querySelector("#cf-project") as HTMLInputElement).value).toBe(
      "Platform",
    );
    await submit(s);
    const [id, request] = s.facade.update.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(id).toBe("c1");
    expect(request).not.toHaveProperty("token");
    expect(request["version"]).toBe(3);
  });

  it("edit: sends a newly typed token", async () => {
    const s = await setup({ id: "c1" });
    type(s.el, "#cf-token", "fresh");
    await submit(s);
    expect(s.facade.update.mock.calls[0]?.[1]).toMatchObject({
      token: "fresh",
    });
  });
});

describe("ConnectionFormPage delete", () => {
  it("delete: Cancel keeps the connection", async () => {
    const s = await setup({ id: "c1", confirm: false });
    (s.el.querySelector("button.delete") as HTMLButtonElement).click();
    await settle(s);
    expect(s.dialog.open).toHaveBeenCalled();
    expect(s.facade.remove).not.toHaveBeenCalled();
  });

  it("delete: removes it and goes to the inbox while others remain", async () => {
    const s = await setup({ id: "c1" });
    s.facade.list.mockResolvedValue([{ ...saved, id: "c2" }]);
    (s.el.querySelector("button.delete") as HTMLButtonElement).click();
    await settle(s);
    expect(s.facade.remove).toHaveBeenCalledWith("c1");
    expect(s.router.navigate).toHaveBeenCalledWith(["/review"]);
  });

  it("delete: the last connection goes to welcome", async () => {
    const s = await setup({ id: "c1" });
    s.facade.list.mockResolvedValue([]);
    (s.el.querySelector("button.delete") as HTMLButtonElement).click();
    await settle(s);
    expect(s.router.navigate).toHaveBeenCalledWith(["/welcome"]);
  });
});

describe("ConnectionFormPage keys and top bar", () => {
  it("Esc and Cancel go back; Esc is ignored when a control already handled it", async () => {
    const s = await setup();
    const input = s.el.querySelector("#cf-url") as HTMLElement;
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
    (s.el.querySelector("button.cancel") as HTMLButtonElement).click();
    expect(s.location.back).toHaveBeenCalledTimes(2);
  });

  it("top bar: the active connection as a plain label, bare without connections", async () => {
    const s = await setup();
    expect(TestBed.inject(TopBar).connection()).toBe("Contoso / Platform");
    expect(TestBed.inject(TopBar).bare()).toBe(false);
    s.fixture.destroy();
    expect(TestBed.inject(TopBar).connection()).toBeUndefined();
    TestBed.resetTestingModule();
    await setup({ others: [] });
    expect(TestBed.inject(TopBar).bare()).toBe(true);
  });
});
