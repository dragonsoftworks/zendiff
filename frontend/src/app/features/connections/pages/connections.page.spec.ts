import { host } from "../../../shared/util/dom.testing";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { find } from "./connection-form.testing";
import { Router, provideRouter } from "@angular/router";
import { FooterStatus } from "../../../core/shell/footer-status";
import { AppError } from "../../../shared/util/app-error";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { ConnectionsFacade } from "../data/connections.facade";
import { ConnectionsPage } from "./connections.page";

function setup(opts?: {
  loading?: boolean;
  listError?: AppError | undefined;
  rows?: { id: string; name: string; detail: string; active: boolean }[];
}) {
  const rows = signal(
    opts?.rows ?? [
      { id: "a", name: "Work", detail: "https://x/acme · Core", active: true },
      { id: "b", name: "Home", detail: "https://x/me · Pets", active: false },
    ],
  );
  const loading = signal(opts?.loading ?? false);
  const listError = signal<AppError | undefined>(opts?.listError);
  const reload = vi.fn();
  const reloadProviders = vi.fn();
  const activate = vi.fn(() => Promise.resolve());
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ConnectionsFacade,
        useValue: { rows, loading, listError },
      },
      {
        provide: ConnectionSwitcher,
        useValue: { reload, reloadProviders, activate },
      },
    ],
  });
  const fixture = TestBed.createComponent(ConnectionsPage);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  return { fixture, rows, loading, listError, reload, activate };
}

describe("ConnectionsPage navigation", () => {
  it("moves focus between rows with the arrow keys", () => {
    const { fixture } = setup();
    const el = host(fixture);
    const edits = el.querySelectorAll<HTMLElement>("button.open");
    edits[0]?.focus();
    const down = new KeyboardEvent("keydown", {
      key: "ArrowDown",
      bubbles: true,
    });
    // CDK's key manager reads keyCode, which jsdom does not fill.
    Object.defineProperty(down, "keyCode", { get: () => 40 });
    edits[0]?.dispatchEvent(down);
    expect(document.activeElement).toBe(edits[1]);
    el.remove();
  });

  it("names each connection in the edit link aria-label", () => {
    const { fixture } = setup();
    const edits = Array.from(
      host(fixture).querySelectorAll<HTMLElement>("a.edit"),
    );
    expect(edits.map((e) => e.getAttribute("aria-label"))).toEqual([
      "Edit Work",
      "Edit Home",
    ]);
    fixture.nativeElement.remove();
  });

  it("goes back on Escape unless already handled by another control", () => {
    const { fixture } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    const prevented = new KeyboardEvent("keydown", {
      key: "Escape",
      cancelable: true,
    });
    prevented.preventDefault();
    document.dispatchEvent(prevented);
    expect(navigate).not.toHaveBeenCalled();

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(navigate).toHaveBeenCalledWith(["/inbox"]);
    fixture.nativeElement.remove();
  });

  it("ignores Escape pressed inside an open overlay", () => {
    const { fixture } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    const pane = document.createElement("div");
    pane.className = "cdk-overlay-container";
    document.body.append(pane);
    pane.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(navigate).not.toHaveBeenCalled();
    pane.remove();
    fixture.nativeElement.remove();
  });
});

describe("ConnectionsPage open", () => {
  const rowButtons = (el: HTMLElement) =>
    el.querySelectorAll<HTMLButtonElement>("button.open");

  it("activates an inactive row and opens the inbox", async () => {
    const { fixture, activate } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    rowButtons(fixture.nativeElement)[1]?.click();
    await fixture.whenStable();
    expect(activate).toHaveBeenCalledWith("b");
    expect(navigate).toHaveBeenCalledWith(["/inbox"]);
    fixture.nativeElement.remove();
  });

  it("only navigates for the active row, and marks it", async () => {
    const { fixture, activate } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    const buttons = rowButtons(fixture.nativeElement);
    expect(buttons[0]?.querySelector("svg")).not.toBeNull();
    expect(buttons[1]?.querySelector("svg")).toBeNull();
    buttons[0]?.click();
    await fixture.whenStable();
    expect(activate).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(["/inbox"]);
    fixture.nativeElement.remove();
  });

  it("shows the error and stays when activation fails", async () => {
    const { fixture, activate } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    activate.mockRejectedValueOnce(
      new AppError(500, "network.unreachable", "down"),
    );
    rowButtons(fixture.nativeElement)[1]?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(navigate).not.toHaveBeenCalled();
    expect(
      fixture.nativeElement.querySelector("app-error-message.open-error"),
    ).not.toBeNull();
    fixture.nativeElement.remove();
  });

  it("keeps the pencil opening the edit form", () => {
    const { fixture } = setup();
    const edit = fixture.nativeElement.querySelector("a.edit");
    expect(edit?.getAttribute("href")).toBe("/connections/a");
    fixture.nativeElement.remove();
  });
});

describe("ConnectionsPage states", () => {
  it("shows skeleton rows while loading, and an error message with Retry on failure", () => {
    const { fixture, loading, listError, reload } = setup({
      rows: [],
      loading: true,
    });
    const root = host(fixture);
    fixture.detectChanges();
    expect(root.querySelectorAll("dsw-row-skeleton .row")).toHaveLength(3);
    loading.set(false);
    listError.set(new AppError(500, "network.unreachable", "down"));
    fixture.detectChanges();
    expect(
      fixture.nativeElement
        .querySelector("app-error-message")
        ?.textContent?.trim(),
    ).toBe("Can't reach the local backend.");
    find(host(fixture), "button.retry", HTMLButtonElement).click();
    expect(reload).toHaveBeenCalledTimes(1);
    fixture.nativeElement.remove();
  });

  it("reports the singular, plural and formatted connection count in the footer", () => {
    const { fixture, rows } = setup();
    expect(TestBed.inject(FooterStatus).text()).toBe("2 connections");
    rows.set([
      { id: "a", name: "Work", detail: "https://x/acme · Core", active: true },
    ]);
    expect(TestBed.inject(FooterStatus).text()).toBe("1 connection");
    rows.set(
      Array.from({ length: 1000 }, (_, i) => ({
        id: `c${i}`,
        name: `Conn ${i}`,
        detail: "https://x · Core",
        active: false,
      })),
    );
    expect(TestBed.inject(FooterStatus).text()).toBe("1,000 connections");
    fixture.nativeElement.remove();
  });
});
