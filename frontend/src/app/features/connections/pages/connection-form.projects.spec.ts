import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { Location } from "@angular/common";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { Router } from "@angular/router";
import type { AppError } from "../../../shared/util/app-error";
import type {
  ConnectionResponse,
  ProjectResponse,
} from "../data/connections.facade";
import { ConnectionsFacade } from "../data/connections.facade";
import { ConnectionFormPage } from "./connection-form.page";
import {
  fieldText,
  gitProviderResponse,
  savedConnection,
  settleForm,
  typeIn,
} from "./connection-form.testing";

const PROJECTS: ProjectResponse[] = [
  { id: "1", name: "Api" },
  { id: "2", name: "Billing Portal" },
  { id: "3", name: "Web" },
];

const URL = "https://git.example.com/acme";
const DEBOUNCE = 500;

async function setup(
  opts: {
    id?: string;
    saved?: ConnectionResponse;
    projects?: () => Promise<ProjectResponse[]>;
  } = {},
) {
  const saved = opts.saved ?? savedConnection({ serverUrl: URL });
  const facade = {
    providers: signal([gitProviderResponse()]),
    providersError: signal<AppError | undefined>(undefined),
    list: vi.fn(() => Promise.resolve([saved])),
    get: vi.fn(() => Promise.resolve(saved)),
    create: vi.fn(),
    projects: vi.fn(opts.projects ?? (() => Promise.resolve(PROJECTS))),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: ConnectionsFacade, useValue: facade },
      {
        provide: ConnectionSwitcher,
        useValue: { reload: vi.fn(), reloadProviders: vi.fn() },
      },
      { provide: Router, useValue: { navigate: vi.fn() } },
      { provide: MatDialog, useValue: { open: vi.fn() } },
      {
        provide: Location,
        useValue: { back: vi.fn(), getState: () => ({ navigationId: 2 }) },
      },
    ],
  });
  const fixture = TestBed.createComponent(ConnectionFormPage);
  if (opts.id) fixture.componentRef.setInput("id", opts.id);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await settleForm(fixture);
  return { fixture, el: fixture.nativeElement as HTMLElement, facade };
}

/** Types, then lets the debounce and the listing run on fake time. */
async function fill(
  s: Awaited<ReturnType<typeof setup>>,
  values: Record<string, string>,
) {
  for (const [selector, value] of Object.entries(values))
    typeIn(s.el, selector, value);
  await vi.advanceTimersByTimeAsync(DEBOUNCE);
  await settleForm(s.fixture);
}

const project = (el: HTMLElement) =>
  el.querySelector("#cf-project") as HTMLInputElement;

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("ConnectionFormPage project picker", () => {
  it("lists the projects once the server URL and token are filled, after the debounce", async () => {
    const s = await setup();
    typeIn(s.el, "#cf-url", URL);
    typeIn(s.el, "#cf-token", "pat");
    await vi.advanceTimersByTimeAsync(DEBOUNCE - 100);
    expect(s.facade.projects).not.toHaveBeenCalled();
    await fill(s, {});
    expect(s.facade.projects).toHaveBeenCalledTimes(1);
    expect(s.facade.projects).toHaveBeenCalledWith({
      providerKind: "azure-devops",
      serverUrl: URL,
      token: "pat",
    });
  });

  it("waits for a valid https URL and a token", async () => {
    const s = await setup();
    await fill(s, { "#cf-url": "http://git.example.com/acme" });
    await fill(s, { "#cf-token": "pat" });
    expect(s.facade.projects).not.toHaveBeenCalled();
  });

  it("asks once for a burst of typing", async () => {
    const s = await setup();
    typeIn(s.el, "#cf-token", "pat");
    typeIn(s.el, "#cf-url", "https://git.example.com/a");
    await vi.advanceTimersByTimeAsync(DEBOUNCE - 100);
    await fill(s, { "#cf-url": URL });
    expect(s.facade.projects).toHaveBeenCalledTimes(1);
  });
});

describe("ConnectionFormPage project picker options and fallback", () => {
  it("filters the options fuzzily as you type, keeping free text", async () => {
    const s = await setup();
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    const form = s.fixture.componentInstance["form"];
    expect(form.controls.project.value).toBe("");
    const names = () =>
      (
        s.fixture.componentInstance as unknown as {
          projectOptions: () => ProjectResponse[];
        }
      )
        .projectOptions()
        .map((p) => p.name);
    expect(names()).toEqual(["Api", "Billing Portal", "Web"]);
    typeIn(s.el, "#cf-project", "billing");
    await settleForm(s.fixture);
    expect(names()).toEqual(["Billing Portal"]);
    typeIn(s.el, "#cf-project", "Something else");
    await settleForm(s.fixture);
    expect(names()).toEqual([]);
    expect(form.controls.project.value).toBe("Something else");
    expect(form.controls.project.valid).toBe(true);
  });

  it("prefills the project when the token sees exactly one", async () => {
    const s = await setup({
      projects: () => Promise.resolve([{ id: "1", name: "Only" }]),
    });
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    expect(project(s.el).value).toBe("Only");
  });

  it("does not overwrite a project already typed", async () => {
    const s = await setup({
      projects: () => Promise.resolve([{ id: "1", name: "Only" }]),
    });
    await fill(s, {
      "#cf-project": "Mine",
      "#cf-url": URL,
      "#cf-token": "pat",
    });
    expect(project(s.el).value).toBe("Mine");
  });
});

describe("ConnectionFormPage project picker failure", () => {
  it("falls back to typing with a quiet hint when listing fails", async () => {
    const s = await setup({
      projects: () => Promise.reject(new Error("unreachable")),
    });
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    expect(fieldText(s.el, "cf-project", "mat-hint")).toBe(
      "Couldn't list projects; type the name. unreachable",
    );
    typeIn(s.el, "#cf-project", "Typed");
    await settleForm(s.fixture);
    expect(s.fixture.componentInstance["form"].controls.project.value).toBe(
      "Typed",
    );
    expect(s.el.querySelector("mat-error")).toBeNull();
  });

  it("clears the hint after a later listing succeeds", async () => {
    const projects = vi
      .fn<() => Promise<ProjectResponse[]>>()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue(PROJECTS);
    const s = await setup({ projects });
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    expect(s.el.querySelector(".projects-failed")).not.toBeNull();
    await fill(s, { "#cf-token": "pat2" });
    expect(s.el.querySelector(".projects-failed")).toBeNull();
  });

  it("reserves the hint space so the form does not shift", async () => {
    const s = await setup({
      projects: () => Promise.reject(new Error("down")),
    });
    const field = s.el
      .querySelector("#cf-project")
      ?.closest("mat-form-field") as HTMLElement;
    expect(field.className).not.toContain("subscript-dynamic-size");
  });
});

describe("ConnectionFormPage project picker when editing", () => {
  it("uses the stored token of the connection while the token is blank", async () => {
    const s = await setup({ id: "c1" });
    await fill(s, {});
    expect(s.facade.projects).toHaveBeenCalledWith({
      providerKind: "azure-devops",
      serverUrl: URL,
      connectionId: "c1",
    });
  });

  it("does not list with the stored token once the server changed", async () => {
    const s = await setup({ id: "c1" });
    s.facade.projects.mockClear();
    await fill(s, { "#cf-url": "https://git.example.com/other" });
    expect(s.facade.projects).not.toHaveBeenCalled();
  });

  it("lists with a newly typed token instead", async () => {
    const s = await setup({ id: "c1" });
    s.facade.projects.mockClear();
    await fill(s, { "#cf-token": "fresh" });
    expect(s.facade.projects).toHaveBeenCalledWith({
      providerKind: "azure-devops",
      serverUrl: URL,
      token: "fresh",
    });
  });

  it("keeps the saved project when the list has one other project", async () => {
    const s = await setup({
      id: "c1",
      projects: () => Promise.resolve([{ id: "9", name: "Other" }]),
    });
    await fill(s, {});
    expect(project(s.el).value).toBe("Core");
  });
});

describe("ConnectionFormPage project picker hints and chevron", () => {
  const hint = (s: Awaited<ReturnType<typeof setup>>) =>
    fieldText(s.el, "cf-project", "mat-hint");

  it("tells what to enter before the server and token are filled", async () => {
    const s = await setup();
    expect(hint(s)).toBe(
      "Enter the server and token to pick from your projects.",
    );
    expect(s.el.querySelector(".project-toggle")).toBeNull();
  });

  it("says it is listing while the request runs", async () => {
    let resolve: (p: ProjectResponse[]) => void = () => undefined;
    const s = await setup({
      projects: () => new Promise((r) => (resolve = r)),
    });
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    expect(hint(s)).toBe("Listing projects…");
    resolve(PROJECTS);
    await settleForm(s.fixture);
    expect(hint(s)).toBe("Pick a project, or type its name.");
  });

  it("invites picking once the projects are loaded", async () => {
    const s = await setup();
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    expect(hint(s)).toBe("Pick a project, or type its name.");
  });

  it("keeps the failure hint when listing fails", async () => {
    const s = await setup({
      projects: () => Promise.reject(new Error("down")),
    });
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    expect(hint(s)).toBe("Couldn't list projects; type the name. down");
    expect(s.el.querySelector(".project-toggle")).toBeNull();
  });

  it("opens the panel from the chevron", async () => {
    const s = await setup();
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    expect(document.querySelector("mat-option")).toBeNull();
    (s.el.querySelector(".project-toggle") as HTMLButtonElement).click();
    await settleForm(s.fixture);
    expect(document.querySelectorAll("mat-option")).toHaveLength(3);
  });

  it("opens the panel on focus while the field is blank", async () => {
    const s = await setup();
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    project(s.el).dispatchEvent(new Event("focus"));
    await settleForm(s.fixture);
    expect(document.querySelectorAll("mat-option")).toHaveLength(3);
  });
});

describe("ConnectionFormPage project picker reopen and match", () => {
  const found = (el: HTMLElement) => el.querySelector(".project-found");
  const open = async (s: Awaited<ReturnType<typeof setup>>) => {
    (s.el.querySelector(".project-toggle") as HTMLButtonElement).click();
    await settleForm(s.fixture);
  };

  it("lists every project again after one is picked", async () => {
    const s = await setup();
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    typeIn(s.el, "#cf-project", "Billing Portal");
    await settleForm(s.fixture);
    await open(s);
    expect(document.querySelectorAll("mat-option")).toHaveLength(3);
  });

  it("filters again when something different is typed", async () => {
    const s = await setup();
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    typeIn(s.el, "#cf-project", "billing");
    await settleForm(s.fixture);
    await open(s);
    expect(document.querySelectorAll("mat-option")).toHaveLength(1);
  });

  it("shows a labelled check only while the text names a project", async () => {
    const s = await setup();
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    expect(found(s.el)).toBeNull();
    typeIn(s.el, "#cf-project", "Billing Portal");
    await settleForm(s.fixture);
    expect(found(s.el)?.getAttribute("aria-label")).toBe("Project found");
    typeIn(s.el, "#cf-project", "Billing");
    await settleForm(s.fixture);
    expect(found(s.el)).toBeNull();
  });

  it("matches case-insensitively and normalizes the name on blur", async () => {
    const s = await setup();
    await fill(s, { "#cf-url": URL, "#cf-token": "pat" });
    typeIn(s.el, "#cf-project", "billing portal");
    await settleForm(s.fixture);
    expect(found(s.el)).not.toBeNull();
    project(s.el).dispatchEvent(new Event("blur"));
    await settleForm(s.fixture);
    expect(project(s.el).value).toBe("Billing Portal");
  });
});
