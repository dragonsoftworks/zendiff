import { Location } from "@angular/common";
import { signal } from "@angular/core";
import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { Router } from "@angular/router";
import { of } from "rxjs";
import type { Mock } from "vitest";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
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

const problem = (code: string, field?: string, status = 422, retry?: number) =>
  new AppError(
    status,
    code,
    code,
    field ? { [field]: [`server says ${code}`] } : {},
    retry,
  );

interface Setup {
  fixture: ComponentFixture<ConnectionFormPage>;
  el: HTMLElement;
  facade: { providers: unknown; list: Mock; get: Mock; create: Mock };
  switcher: { reload: Mock };
  router: { navigate: ReturnType<typeof vi.fn> };
}

async function settle(s: Setup): Promise<void> {
  await s.fixture.whenStable();
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  s.fixture.detectChanges();
  await s.fixture.whenStable();
}

async function setup(
  opts: { id?: string; focus?: string; others?: ConnectionResponse[] } = {},
): Promise<Setup> {
  const facade = {
    providers: signal([{ kind: "azuredevops", displayName: "Azure DevOps" }]),
    list: vi.fn(() => Promise.resolve(opts.others ?? [saved])),
    get: vi.fn(() => Promise.resolve(saved)),
    create: vi.fn(() => Promise.resolve(saved)),
  };
  const switcher = { reload: vi.fn() };
  const router = { navigate: vi.fn(() => Promise.resolve(true)) };
  TestBed.configureTestingModule({
    providers: [
      { provide: ConnectionsFacade, useValue: facade },
      { provide: ConnectionSwitcher, useValue: switcher },
      { provide: Router, useValue: router },
      {
        provide: MatDialog,
        useValue: { open: vi.fn(() => ({ afterClosed: () => of(true) })) },
      },
      {
        provide: Location,
        useValue: { back: vi.fn(), getState: () => ({ navigationId: 2 }) },
      },
    ],
  });
  const fixture = TestBed.createComponent(ConnectionFormPage);
  if (opts.id) fixture.componentRef.setInput("id", opts.id);
  if (opts.focus) fixture.componentRef.setInput("focus", opts.focus);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  const s: Setup = {
    fixture,
    el: fixture.nativeElement as HTMLElement,
    facade,
    switcher,
    router,
  };
  await settle(s);
  return s;
}

const typeIn = (el: HTMLElement, sel: string, val: string) => {
  const input = el.querySelector(sel) as HTMLInputElement;
  input.value = val;
  input.dispatchEvent(new Event("input"));
};
const fill = (el: HTMLElement) => {
  typeIn(el, "#cf-url", "https://dev.azure.com/contoso");
  typeIn(el, "#cf-project", "Platform");
  typeIn(el, "#cf-token", "secret");
};
const submit = async (s: Setup) => {
  (s.el.querySelector("button.save") as HTMLButtonElement).click();
  await settle(s);
};
const errorOf = (el: HTMLElement, id: string) =>
  (
    el
      .querySelector(`#${id}`)
      ?.closest("mat-form-field")
      ?.querySelector("mat-error")?.textContent ?? ""
  )
    .replace(/\s+/g, " ")
    .trim();

afterEach(() => document.body.replaceChildren());

describe("ConnectionFormPage", () => {
  it("shows Add connection with Test and save, Cancel and no Delete", async () => {
    const s = await setup({ others: [] });
    expect(s.el.querySelector("h1")?.textContent).toBe("Add connection");
    expect(s.el.querySelector("button.save")?.textContent?.trim()).toBe(
      "Test and save",
    );
    expect(s.el.querySelector("button.delete")).toBeNull();
    expect(s.el.querySelector("#cf-provider")?.textContent).toContain(
      "Azure DevOps",
    );
  });

  it("asks for the server URL, and rejects a malformed one, without calling the server", async () => {
    const s = await setup();
    await submit(s);
    expect(errorOf(s.el, "cf-url")).toBe("Enter the server URL");
    typeIn(s.el, "#cf-url", "dev.azure.com");
    await submit(s);
    expect(errorOf(s.el, "cf-url")).toBe(
      "Enter a full URL starting with https://",
    );
    expect(s.facade.create).not.toHaveBeenCalled();
  });

  it("focuses token on focus=token and toggles token visibility", async () => {
    const s = await setup({ id: "c1", focus: "token" });
    expect(document.activeElement?.id).toBe("cf-token");
    const input = s.el.querySelector("#cf-token") as HTMLInputElement;
    const toggle = s.el.querySelector("button.reveal") as HTMLButtonElement;
    expect([
      input.type,
      toggle.getAttribute("aria-pressed"),
      toggle.getAttribute("aria-label"),
    ]).toEqual(["password", "false", "Show token"]);
    toggle.click();
    s.fixture.detectChanges();
    expect([
      input.type,
      toggle.getAttribute("aria-pressed"),
      toggle.getAttribute("aria-label"),
    ]).toEqual(["text", "true", "Hide token"]);
  });
});

describe("ConnectionFormPage errors", () => {
  it.each([
    {
      code: "connections.unauthorized",
      status: 403,
      field: "cf-token",
      text: "The token was rejected. It may be mistyped, expired or revoked.",
    },
    {
      code: "connections.not-found",
      status: 404,
      field: "cf-project",
      text: 'No project "Platform" on this server.',
    },
    {
      code: "validation",
      status: 400,
      errField: "serverUrl",
      field: "cf-url",
      text: "server says validation",
    },
  ])(
    "places $code at $field and focuses it",
    async ({ code, status, errField, field, text }) => {
      const s = await setup();
      s.facade.create.mockRejectedValue(problem(code, errField, status));
      fill(s.el);
      await submit(s);
      expect(errorOf(s.el, field)).toBe(text);
      expect(document.activeElement?.id).toBe(field);
    },
  );

  it("puts a missing scope at the token field with a Create token link", async () => {
    const s = await setup();
    s.facade.create.mockRejectedValue(
      problem("connections.forbidden", undefined, 403),
    );
    fill(s.el);
    await submit(s);
    expect(errorOf(s.el, "cf-token")).toContain(
      "The token lacks Code (Read & Write).",
    );
    expect(s.el.querySelector("mat-error a")?.getAttribute("href")).toBe(
      "https://dev.azure.com/contoso/_usersSettings/tokens",
    );
  });
});

describe("ConnectionFormPage banners and submit", () => {
  it("shows throttled Retry-After, unavailable and keychain errors as banners", async () => {
    const s = await setup();
    fill(s.el);
    s.facade.create.mockRejectedValueOnce(
      problem("connections.throttled", undefined, 503, 30),
    );
    await submit(s);
    expect(s.el.querySelector(".banner")?.textContent).toBe(
      "dev.azure.com is rate limiting requests. Try again in 30 s.",
    );
    s.facade.create.mockRejectedValueOnce(
      problem("connections.unavailable", undefined, 502),
    );
    await submit(s);
    expect(s.el.querySelector(".banner")?.textContent).toBe(
      "Can't reach dev.azure.com. Check the URL, your network or proxy.",
    );
    s.facade.create.mockRejectedValueOnce(
      problem("connections.keychain-unavailable", undefined, 502),
    );
    await submit(s);
    expect(s.el.querySelector(".banner")?.textContent).toBe(
      "The system keychain is unavailable, and ZenDiff stores tokens only there.",
    );
    expect(s.el.querySelector("mat-error")).toBeNull();
  });

  it("disables save while testing and opens the inbox on success", async () => {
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
    expect(s.facade.create).toHaveBeenCalledWith({
      providerKind: "azuredevops",
      serverUrl: "https://dev.azure.com/contoso",
      project: "Platform",
      token: "secret",
    });
    expect(s.switcher.reload).toHaveBeenCalledTimes(1);
    expect(s.router.navigate).toHaveBeenCalledWith(["/review"]);
  });
});
