import { Location } from "@angular/common";
import { signal } from "@angular/core";
import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { Router } from "@angular/router";
import { of } from "rxjs";
import type { Mock } from "vitest";
import { TopBar } from "../../../core/shell/top-bar";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { AppError } from "../../../shared/util/app-error";
import type { ConnectionResponse } from "../data/connections.facade";
import {
  ConnectionsFacade,
  CredentialKind,
  ProviderKind,
} from "../data/connections.facade";
import { ConnectionFormPage } from "./connection-form.page";

const saved: ConnectionResponse = {
  id: "c1",
  name: "Contoso / Platform",
  providerKind: ProviderKind.azure_devops,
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
  facade: {
    providers: unknown;
    providersError: ReturnType<typeof signal<AppError | undefined>>;
    list: Mock;
    get: Mock;
    create: Mock;
  };
  switcher: { reload: Mock };
  router: { navigate: ReturnType<typeof vi.fn> };
}

async function settle(s: Setup): Promise<void> {
  TestBed.tick();
  await s.fixture.whenStable();
  s.fixture.detectChanges();
  await s.fixture.whenStable();
}

async function setup(
  opts: {
    id?: string;
    focus?: string;
    others?: ConnectionResponse[];
    list?: () => Promise<ConnectionResponse[]>;
    providersError?: AppError | undefined;
    initialBare?: boolean;
  } = {},
): Promise<Setup> {
  const facade = {
    providers: signal([
      {
        kind: ProviderKind.azure_devops,
        displayName: "Azure DevOps",
        capabilities: {
          credentialKinds: [CredentialKind.PERSONAL_ACCESS_TOKEN],
        },
      },
    ]),
    providersError: signal<AppError | undefined>(opts.providersError),
    list: vi.fn(opts.list ?? (() => Promise.resolve(opts.others ?? [saved]))),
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
  if (opts.initialBare !== undefined) {
    TestBed.inject(TopBar).setBare(opts.initialBare);
  }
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
  const before = s.facade.create.mock.results.length;
  (s.el.querySelector("button.save") as HTMLButtonElement).click();
  const created = s.facade.create.mock.results[before]?.value as
    | Promise<unknown>
    | undefined;
  await created?.catch(() => undefined);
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

  it("shows providersError through app-error-message", async () => {
    const s = await setup({
      providersError: new AppError(500, "network.unreachable", "down"),
    });
    expect(
      s.el
        .querySelector(".providers-error app-error-message")
        ?.textContent?.trim(),
    ).toBe("The local backend is not reachable.");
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

describe("ConnectionFormPage validation and top bar", () => {
  it("rejects an http URL and names the project and token when empty", async () => {
    const s = await setup();
    typeIn(s.el, "#cf-url", "http://dev.azure.com/contoso");
    await submit(s);
    expect(errorOf(s.el, "cf-url")).toBe(
      "Enter a full URL starting with https://",
    );
    expect(errorOf(s.el, "cf-project")).toBe("Enter the project");
    expect(errorOf(s.el, "cf-token")).toBe("Enter the token");
  });

  it("shows a server error on the name field", async () => {
    const s = await setup();
    s.facade.create.mockRejectedValue(problem("validation", "name", 400));
    fill(s.el);
    await submit(s);
    expect(errorOf(s.el, "cf-name")).toBe("server says validation");
  });

  it("renders banners through app-error-message", async () => {
    const s = await setup();
    s.facade.create.mockRejectedValue(
      problem("connections.keychain-unavailable", undefined, 502),
    );
    fill(s.el);
    await submit(s);
    expect(
      s.el.querySelector(".banner app-error-message p")?.textContent,
    ).toContain("keychain is unavailable");
  });

  it("starts the top bar bare before the list answers on Add", async () => {
    let answer: (v: ConnectionResponse[]) => void = () => undefined;
    const pending = new Promise<ConnectionResponse[]>((r) => (answer = r));
    const s = await setup({ list: () => pending });
    const bar = TestBed.inject(TopBar);
    expect(bar.bare()).toBe(true);
    answer([saved]);
    await pending;
    await settle(s);
    expect(bar.bare()).toBe(false);
  });

  it("restores the top bar bare state when list fails on Add", async () => {
    const failed = Promise.reject(new Error("x"));
    await setup({ list: () => failed, initialBare: false });
    await failed.catch(() => undefined);
    TestBed.tick();
    expect(TestBed.inject(TopBar).bare()).toBe(false);
  });

  it("keeps the top bar when the list fails", async () => {
    const bar = () => TestBed.inject(TopBar);
    const s = await setup({
      id: "c1",
      list: () => Promise.reject(new Error("x")),
    });
    expect(bar().bare()).toBe(false);
    expect(s.el.querySelector("app-error-message")).toBeNull();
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
    expect(s.el.querySelector(".banner")?.textContent?.trim()).toBe(
      "dev.azure.com is rate limiting requests. Try again in 30 s.",
    );
    s.facade.create.mockRejectedValueOnce(
      problem("connections.unavailable", undefined, 502),
    );
    await submit(s);
    expect(s.el.querySelector(".banner")?.textContent?.trim()).toBe(
      "Can't reach dev.azure.com. Check the URL, your network or proxy.",
    );
    s.facade.create.mockRejectedValueOnce(
      problem("connections.keychain-unavailable", undefined, 502),
    );
    await submit(s);
    expect(s.el.querySelector(".banner")?.textContent?.trim()).toBe(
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
      providerKind: ProviderKind.azure_devops,
      serverUrl: "https://dev.azure.com/contoso",
      project: "Platform",
      token: "secret",
    });
    expect(s.switcher.reload).toHaveBeenCalledTimes(1);
    expect(s.router.navigate).toHaveBeenCalledWith(["/review"]);
  });
});
