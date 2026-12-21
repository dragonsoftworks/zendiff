import { UnsavedChanges } from "../../../core/forms/unsaved-changes";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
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
  ConnectionsFacade,
  CredentialKind,
  ProviderKind,
} from "../data/connections.facade";
import { ConnectionFormPage } from "./connection-form.page";
import {
  capabilities,
  fieldText,
  savedConnection,
  settleForm,
  typeIn,
} from "./connection-form.testing";

const caps = capabilities;

const primaryProvider: ProviderResponse = {
  kind: ProviderKind.azure_devops,
  displayName: "Git Host",
  capabilities: caps([CredentialKind.PERSONAL_ACCESS_TOKEN]),
  guide: {
    serverUrlExamples: [
      "https://git.example.com/org",
      "https://onprem.example.com/tfs/Default",
    ],
    tokenPageUrlTemplate: "{serverUrl}/settings/tokens",
    requiredScopes: ["Code (Read & Write)"],
  },
};

const altProvider: ProviderResponse = {
  kind: "alt-host" as ProviderKind,
  displayName: "Alt Host",
  capabilities: caps([CredentialKind.PERSONAL_ACCESS_TOKEN]),
  guide: {
    serverUrlExamples: ["https://alt.example.com"],
    tokenPageUrlTemplate: "{serverUrl}/-/tokens",
    requiredScopes: ["read_api", "write_repo"],
  },
};

const noTokenProvider: ProviderResponse = {
  kind: "oauth-host" as ProviderKind,
  displayName: "OAuth Host",
  capabilities: caps([]),
  guide: {
    serverUrlExamples: ["https://oauth.example.com"],
    tokenPageUrlTemplate: "javascript:alert(1)",
    requiredScopes: [],
  },
};

const saved = savedConnection({
  name: "Contoso / Platform",
  serverUrl: "https://git.example.com/contoso",
  project: "Platform",
});
const settle = settleForm;

async function setup(
  opts: {
    id?: string;
    focus?: string;
    others?: ConnectionResponse[];
    list?: () => Promise<ConnectionResponse[]>;
    providers?: ProviderResponse[];
    providersError?: AppError;
    initialBare?: boolean;
  } = {},
) {
  const facade = {
    providers: signal(opts.providers ?? [primaryProvider]),
    providersError: signal<AppError | undefined>(opts.providersError),
    list: vi.fn(opts.list ?? (() => Promise.resolve(opts.others ?? [saved]))),
    get: vi.fn(() => Promise.resolve(saved)),
    create: vi.fn(() => Promise.resolve(saved)),
  };
  const switcher = { reload: vi.fn(), reloadProviders: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      { provide: ConnectionsFacade, useValue: facade },
      { provide: ConnectionSwitcher, useValue: switcher },
      { provide: Router, useValue: { navigate: vi.fn() } },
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
  if (opts.initialBare !== undefined)
    TestBed.inject(TopBar).setBare(opts.initialBare);
  const fixture = TestBed.createComponent(ConnectionFormPage);
  if (opts.id) fixture.componentRef.setInput("id", opts.id);
  if (opts.focus) fixture.componentRef.setInput("focus", opts.focus);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await settle(fixture);
  return {
    fixture,
    el: fixture.nativeElement as HTMLElement,
    facade,
    switcher,
  };
}

afterEach(() => document.body.replaceChildren());

describe("ConnectionFormPage guide bindings", () => {
  it("registers its dirty state with UnsavedChanges", async () => {
    const s = await setup({});
    const unsaved = TestBed.inject(UnsavedChanges);
    expect(unsaved.hasUnsavedChanges()).toBe(false);

    typeIn(s.el, "#cf-name", "Mine");
    s.fixture.detectChanges();

    expect(unsaved.hasUnsavedChanges()).toBe(true);
    s.fixture.destroy();
    expect(unsaved.hasUnsavedChanges()).toBe(false);
  });

  it("populates label, placeholder, on-prem hint, scope hint and token link from guide", async () => {
    const s = await setup({ others: [] });
    expect(s.el.querySelector("h1")?.textContent).toBe("Add connection");
    expect(s.el.querySelector("button.save")?.textContent?.trim()).toBe(
      "Test and save",
    );
    expect(s.el.querySelector("button.delete")).toBeNull();
    expect(s.el.querySelector("#cf-provider")?.textContent).toContain(
      "Git Host",
    );
    expect(
      (s.el.querySelector("#cf-url") as HTMLInputElement).placeholder,
    ).toBe("https://git.example.com/org");
    expect(fieldText(s.el, "cf-url", "mat-hint")).toBe(
      "On-premises, e.g. https://onprem.example.com/tfs/Default",
    );
    expect(fieldText(s.el, "cf-token", "mat-hint")).toContain(
      "Needs Code (Read & Write).",
    );
    expect(s.el.querySelector(".token-org-hint")?.textContent).toContain(
      "Scope the token to this one organization.",
    );
    expect(s.el.querySelector("mat-hint a.token-link")).toBeNull();

    typeIn(s.el, "#cf-url", "https://git.example.com/acme/");
    await settle(s.fixture);
    const link = s.el.querySelector("mat-hint a.token-link");
    expect(link?.getAttribute("href")).toBe(
      "https://git.example.com/acme/settings/tokens",
    );
    expect(link?.getAttribute("target")).toBeNull();
  });
});

describe("ConnectionFormPage provider switching", () => {
  it("updates guide hints and credential fields when switching providers", async () => {
    const s = await setup({
      providers: [primaryProvider, altProvider, noTokenProvider],
    });
    const form = s.fixture.componentInstance["form"];
    form.controls.providerKind.setValue(altProvider.kind);
    typeIn(s.el, "#cf-url", "https://alt.example.com/team");
    await settle(s.fixture);
    expect(
      (s.el.querySelector("#cf-url") as HTMLInputElement).placeholder,
    ).toBe("https://alt.example.com");
    expect(fieldText(s.el, "cf-url", "mat-hint")).toBe("");
    expect(fieldText(s.el, "cf-token", "mat-hint")).toContain(
      "Needs read_api, write_repo.",
    );
    expect(
      s.el.querySelector("mat-hint a.token-link")?.getAttribute("href"),
    ).toBe("https://alt.example.com/team/-/tokens");
    form.controls.providerKind.setValue(noTokenProvider.kind);
    await settle(s.fixture);
    expect(s.el.querySelector("#cf-token")).toBeNull();
  });

  it("hides the Create token link when the guide template is not http/https", async () => {
    const unsafe = {
      ...primaryProvider,
      guide: {
        ...primaryProvider.guide,
        tokenPageUrlTemplate: "javascript:alert(1)",
      },
    };
    const s = await setup({ providers: [unsafe] });
    typeIn(s.el, "#cf-url", "https://git.example.com/acme");
    await settle(s.fixture);
    expect(s.el.querySelector("mat-hint a.token-link")).toBeNull();
  });
});

describe("ConnectionFormPage validation, focus and top bar", () => {
  it("shows providersError through app-error-message", async () => {
    const s = await setup({
      providersError: new AppError(500, "network.unreachable", "down"),
    });
    expect(
      s.el
        .querySelector(".providers-error app-error-message")
        ?.textContent?.trim(),
    ).toBe("Can't reach the local backend.");
  });

  it("reloads the providers when Retry is pressed", async () => {
    const s = await setup({
      providersError: new AppError(500, "network.unreachable", "down"),
    });
    (
      s.el.querySelector(".providers-error .retry-providers") as HTMLElement
    ).click();
    expect(s.switcher.reloadProviders).toHaveBeenCalledTimes(1);
  });

  it("validates empty and malformed inputs without calling the server", async () => {
    const s = await setup();
    (s.el.querySelector("button.save") as HTMLButtonElement).click();
    await settle(s.fixture);
    expect(fieldText(s.el, "cf-url", "mat-error")).toBe(
      "Enter the server URL.",
    );
    expect(fieldText(s.el, "cf-project", "mat-error")).toBe(
      "Enter the project.",
    );
    expect(fieldText(s.el, "cf-token", "mat-error")).toBe("Enter the token.");
    typeIn(s.el, "#cf-url", "http://git.example.com/acme");
    (s.el.querySelector("button.save") as HTMLButtonElement).click();
    await settle(s.fixture);
    expect(fieldText(s.el, "cf-url", "mat-error")).toBe(
      "Enter a full URL starting with https://.",
    );
    expect(s.facade.create).not.toHaveBeenCalled();
  });
});

describe("ConnectionFormPage focus and top bar", () => {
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

  it("starts the top bar bare on Add before the list answers", async () => {
    let answer: (v: ConnectionResponse[]) => void = () => undefined;
    const pending = new Promise<ConnectionResponse[]>((r) => (answer = r));
    const s = await setup({ list: () => pending });
    expect(TestBed.inject(TopBar).bare()).toBe(true);
    answer([saved]);
    await pending;
    await settle(s.fixture);
    expect(TestBed.inject(TopBar).bare()).toBe(false);
  });

  it("restores the top bar bare state when list fails on Add", async () => {
    const failed = Promise.reject(new Error("x"));
    await setup({ list: () => failed, initialBare: false });
    await failed.catch(() => undefined);
    TestBed.tick();
    expect(TestBed.inject(TopBar).bare()).toBe(false);
  });
});
