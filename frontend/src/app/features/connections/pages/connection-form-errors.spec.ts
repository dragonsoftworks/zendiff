import { host } from "../../../shared/util/dom.testing";
import { Location } from "@angular/common";
import { signal } from "@angular/core";
import type {} from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { Router } from "@angular/router";
import { of } from "rxjs";
import { TopBar } from "../../../core/shell/top-bar";
import { AppError } from "../../../shared/util/app-error";
import type {
  ConnectionResponse,
  ProviderResponse,
} from "../data/connections.facade";
import {
  ConnectionSavedError,
  ConnectionsFacade,
  ProviderKind,
} from "../data/connections.facade";
import { ConnectionFormPage } from "./connection-form.page";
import {
  errorOf,
  find,
  gitProviderResponse,
  savedConnection,
  settleForm,
  typeIn,
} from "./connection-form.testing";

const problem = (
  code: string,
  field?: string,
  status = 422,
  retry?: number,
  details?: { requiredScopes?: string[]; tokenPageUrl?: string },
) =>
  new AppError(
    status,
    code,
    code,
    field ? { [field]: [`server says ${code}`] } : {},
    retry,
    details,
  );

async function setup(
  opts: {
    id?: string;
    focus?: string;
    list?: () => Promise<ConnectionResponse[]>;
    providers?: ProviderResponse[];
  } = {},
) {
  const providersSignal = signal(opts.providers ?? [gitProvider]);
  const facade = {
    providers: providersSignal,
    providersError: signal<AppError | undefined>(undefined),
    list: vi.fn(opts.list ?? (() => Promise.resolve([saved]))),
    get: vi.fn(() => Promise.resolve(saved)),
    create: vi.fn(() => Promise.resolve(saved)),
    update: vi.fn(() => Promise.resolve(saved)),
  };
  const router = { navigate: vi.fn(() => Promise.resolve(true)) };
  const location = { back: vi.fn(), getState: () => ({ navigationId: 2 }) };
  TestBed.configureTestingModule({
    providers: [
      { provide: ConnectionsFacade, useValue: facade },
      { provide: Router, useValue: router },
      {
        provide: MatDialog,
        useValue: { open: vi.fn(() => ({ afterClosed: () => of(true) })) },
      },
      { provide: Location, useValue: location },
    ],
  });
  const fixture = TestBed.createComponent(ConnectionFormPage);
  if (opts.id) fixture.componentRef.setInput("id", opts.id);
  if (opts.focus) fixture.componentRef.setInput("focus", opts.focus);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await settle(fixture);
  return {
    fixture,
    el: host(fixture),
    facade,
    providersSignal,
    router,
    location,
  };
}

type S = Awaited<ReturnType<typeof setup>>;
const gitProvider = gitProviderResponse();
const saved = savedConnection();
const settle = settleForm;
const fill = (el: HTMLElement) => {
  typeIn(el, "#cf-url", "https://git.example.com/acme");
  typeIn(el, "#cf-project", "Core");
  typeIn(el, "#cf-token", "secret");
};
const submit = async (s: S) => {
  const before = s.facade.create.mock.results.length;
  find(s.el, "button.save", HTMLButtonElement).click();
  await s.facade.create.mock.results[before]?.value?.catch(() => undefined);
  await settle(s.fixture);
};
afterEach(() => document.body.replaceChildren());

describe("ConnectionFormPage server errors", () => {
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
      text: 'No project "Core" on this server.',
    },
    {
      code: "validation",
      status: 400,
      errField: "serverUrl",
      field: "cf-url",
      text: "server says validation",
    },
    {
      code: "validation",
      status: 400,
      errField: "name",
      field: "cf-name",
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
});

describe("ConnectionFormPage forbidden and banner errors", () => {
  it("uses guide scopes and template for forbidden errors when problem omits them", async () => {
    const s = await setup();
    s.facade.create.mockRejectedValue(
      problem("connections.forbidden", undefined, 403),
    );
    fill(s.el);
    await submit(s);
    expect(errorOf(s.el, "cf-token")).toContain(
      "The token lacks Repo (Read & Write).",
    );
    expect(s.el.querySelector(".message.error a")?.getAttribute("href")).toBe(
      "https://git.example.com/acme/settings/tokens",
    );
  });

  it("prefers problem requiredScopes and tokenPageUrl on forbidden errors", async () => {
    const s = await setup();
    s.facade.create.mockRejectedValue(
      problem("connections.forbidden", undefined, 403, undefined, {
        requiredScopes: ["Repo (Read)"],
        tokenPageUrl: "https://tokens.example.com/scoped",
      }),
    );
    fill(s.el);
    await submit(s);
    expect(errorOf(s.el, "cf-token")).toContain("The token lacks Repo (Read).");
    expect(s.el.querySelector(".message.error a")?.getAttribute("href")).toBe(
      "https://tokens.example.com/scoped",
    );
  });

  it("shows throttled, unavailable and keychain errors as banners via app-error-message", async () => {
    const s = await setup();
    fill(s.el);
    s.facade.create.mockRejectedValueOnce(
      problem("connections.throttled", undefined, 503, 30),
    );
    await submit(s);
    expect(
      s.el.querySelector("app-error-message.banner p")?.textContent?.trim(),
    ).toBe("git.example.com is rate limiting requests. Try again in 30 s.");
    s.facade.create.mockRejectedValueOnce(
      problem("connections.unavailable", undefined, 502),
    );
    await submit(s);
    expect(s.el.querySelector(".banner")?.textContent?.trim()).toBe(
      "Can't reach git.example.com. Check the URL, your network or proxy.",
    );
    s.facade.create.mockRejectedValueOnce(
      problem("connections.keychain-unavailable", undefined, 502),
    );
    await submit(s);
    expect(s.el.querySelector(".banner")?.textContent?.trim()).toBe(
      "The system keychain is unavailable, and ZenDiff stores tokens only there.",
    );
    expect(s.el.querySelector(".message.error")).toBeNull();
  });
});

describe("ConnectionFormPage submit, reconnect and escape", () => {
  it("disables save while testing and opens the inbox on success", async () => {
    const s = await setup();
    let finish: (value: ConnectionResponse) => void = () => undefined;
    s.facade.create.mockReturnValue(
      new Promise<ConnectionResponse>((resolve) => (finish = resolve)),
    );
    fill(s.el);
    find(s.el, "button.save", HTMLButtonElement).click();
    s.fixture.detectChanges();
    const button = find(s.el, "button.save", HTMLButtonElement);
    expect([
      button.textContent?.trim(),
      button.getAttribute("aria-disabled"),
    ]).toEqual(["Testing…", "true"]);
    finish(saved);
    await settle(s.fixture);
    expect(s.facade.create).toHaveBeenCalledWith({
      providerKind: ProviderKind.azure_devops,
      serverUrl: "https://git.example.com/acme",
      project: "Core",
      token: "secret",
    });
    expect(s.router.navigate).toHaveBeenCalledWith(["/inbox"]);
  });
});

describe("ConnectionFormPage reconnect and escape", () => {
  it("focuses token on focus=token once providers resolve asynchronously", async () => {
    const s = await setup({ id: "c1", focus: "token", providers: [] });
    expect(s.el.querySelector("#cf-token")).toBeNull();
    s.providersSignal.set([gitProvider]);
    await settle(s.fixture);
    expect(document.activeElement?.id).toBe("cf-token");
    find(s.el, "#cf-name", HTMLInputElement).focus();
    s.providersSignal.set([gitProviderResponse()]);
    await settle(s.fixture);
    expect(document.activeElement?.id).toBe("cf-name");
  });

  it("retries submit after a server error and cancels with Esc on body", async () => {
    const s = await setup({ list: () => Promise.reject(new Error("x")) });
    expect(TestBed.inject(TopBar).bare()).toBe(false);
    fill(s.el);
    s.facade.create.mockRejectedValueOnce(
      problem("connections.unauthorized", undefined, 403),
    );
    await submit(s);
    expect(errorOf(s.el, "cf-token")).toContain("The token was rejected.");
    s.facade.create.mockResolvedValueOnce(saved);
    await submit(s);
    expect(s.facade.create).toHaveBeenCalledTimes(2);
    s.facade.create.mockRejectedValueOnce(
      problem("connections.keychain-unavailable", undefined, 503),
    );
    await submit(s);
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(s.location.back).toHaveBeenCalledTimes(1);
  });

  it("ignores Escape pressed inside an open overlay", async () => {
    const s = await setup();
    const pane = document.createElement("div");
    pane.className = "cdk-overlay-container";
    const inner = document.createElement("button");
    pane.appendChild(inner);
    document.body.appendChild(pane);
    inner.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(s.location.back).not.toHaveBeenCalled();
  });
});

describe("ConnectionFormPage saved but not activated", () => {
  it("switches to edit mode so a retry updates instead of creating a duplicate", async () => {
    const s = await setup();
    fill(s.el);
    s.facade.create.mockRejectedValueOnce(
      new ConnectionSavedError(
        saved,
        problem("connections.unavailable", undefined, 503),
      ),
    );
    await submit(s);
    expect(s.el.querySelector("button.delete")).not.toBeNull();

    find(s.el, "button.save", HTMLButtonElement).click();
    await settle(s.fixture);
    expect(s.facade.create).toHaveBeenCalledTimes(1);
    expect(s.facade.update).toHaveBeenCalledTimes(1);
    expect(s.facade.update).toHaveBeenCalledWith("c1", expect.anything());
  });
});
