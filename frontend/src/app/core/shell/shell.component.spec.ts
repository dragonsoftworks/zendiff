import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { AppError } from "../../shared/util/app-error";
import { FooterStatus } from "./footer-status";
import { ConnectionSwitcher } from "../connections/connection-switcher";
import { shellSwitcherStub } from "../connections/connection-switcher.testing";
import { ShellComponent } from "./shell.component";
import { ShortcutHints } from "./shortcut-hints";
import { SyncStatus } from "./sync-status";
import { TopBar } from "./top-bar";

describe("ShellComponent", () => {
  it("shows the footer source text and follows it", () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub(),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    const text = signal("https://x/pr/1");
    TestBed.inject(FooterStatus).setSource(text);
    fixture.detectChanges();
    const status = fixture.nativeElement.querySelector(
      ".status",
    ) as HTMLElement;
    expect(status.textContent).toBe("https://x/pr/1");
    text.set("Loaded");
    fixture.detectChanges();
    expect(status.textContent).toBe("Loaded");
    TestBed.inject(FooterStatus).setSource(undefined);
    fixture.detectChanges();
    expect(status.textContent).toBe("");
  });

  it("shows the page's shortcut hints and clears them", () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub(),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    const hints = TestBed.inject(ShortcutHints);
    hints.setHints("A · B");
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector(".hints") as HTMLElement;
    expect(el.textContent).toBe("A · B");
    hints.setHints(undefined);
    fixture.detectChanges();
    expect(el.textContent).toBe("");
  });
});

describe("ShellComponent bare top bar", () => {
  it("hides connection, sync and settings controls when top bar is bare", () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub(),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    TestBed.inject(SyncStatus).setSource({
      loadedAt: signal(1),
      refresh: () => undefined,
    });
    TestBed.inject(TopBar).setBare(true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector(".connection")).toBeNull();
    expect(el.querySelector(".synced")).toBeNull();
    expect(el.querySelector(".refresh")).toBeNull();
    expect(el.querySelector(".settings")).toBeNull();
    expect(el.querySelector(".theme")).not.toBeNull();
  });
});

describe("ShellComponent connection menu", () => {
  function setup() {
    const activate = vi.fn(() => Promise.resolve());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub({
            items: () => [
              { id: "a", name: "Work", active: false },
              { id: "b", name: "Home", active: true },
            ],
            activeName: () => "Home",
            activate,
          }),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector("button.connection") as HTMLElement
    ).click();
    fixture.detectChanges();
    return { fixture, activate };
  }

  function menuItems(): HTMLElement[] {
    return Array.from(
      document.querySelectorAll<HTMLElement>("[mat-menu-item]"),
    );
  }

  it("lists connections with a check on the active one, then Add and Manage", () => {
    const { fixture } = setup();
    expect(
      fixture.nativeElement.querySelector("button.connection .name")
        .textContent,
    ).toBe("Home");
    const items = menuItems();
    expect(items.map((i) => i.textContent?.trim())).toEqual([
      "Work",
      "Home",
      "Add connection…",
      "Manage connections…",
    ]);
    expect(items[0]?.querySelector("svg")).toBeNull();
    expect(items[1]?.querySelector("svg")).not.toBeNull();
    expect(items[2]?.getAttribute("href")).toBe("/connections/new");
    expect(items[3]?.getAttribute("href")).toBe("/connections");
  });
});

function setup() {
  const activate = vi.fn(() => Promise.resolve());
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ConnectionSwitcher,
        useValue: shellSwitcherStub({
          items: () => [
            { id: "a", name: "Work", active: false },
            { id: "b", name: "Home", active: true },
          ],
          activeName: () => "Home",
          activate,
        }),
      },
    ],
  });
  const fixture = TestBed.createComponent(ShellComponent);
  fixture.detectChanges();
  (
    fixture.nativeElement.querySelector("button.connection") as HTMLElement
  ).click();
  fixture.detectChanges();
  return { fixture, activate };
}

function menuItems(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[mat-menu-item]"));
}

describe("ShellComponent connection pick", () => {
  it("activates the picked connection and opens its inbox", async () => {
    const { fixture, activate } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    menuItems()[0]?.click();
    await fixture.whenStable();
    expect(activate).toHaveBeenCalledWith("a");
    expect(navigate).toHaveBeenCalledWith(["/inbox"]);
  });

  it("opens the inbox without re-activating the active connection", async () => {
    const { fixture, activate } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    menuItems()[1]?.click();
    await fixture.whenStable();
    expect(activate).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(["/inbox"]);
  });
});

describe("ShellComponent connection pick in review", () => {
  it("does nothing when the current connection is picked in review", async () => {
    const { fixture, activate } = setup();
    const router = TestBed.inject(Router);
    vi.spyOn(router, "url", "get").mockReturnValue("/review/b/42");
    const navigate = vi.spyOn(router, "navigate");
    menuItems()[1]?.click();
    await fixture.whenStable();
    expect(activate).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("opens the other connection's inbox when picked in review", async () => {
    const { fixture, activate } = setup();
    const router = TestBed.inject(Router);
    vi.spyOn(router, "url", "get").mockReturnValue("/review/b/42");
    const navigate = vi.spyOn(router, "navigate");
    menuItems()[0]?.click();
    await fixture.whenStable();
    expect(activate).toHaveBeenCalledWith("a");
    expect(navigate).toHaveBeenCalledWith(["/inbox"]);
  });

  it("stays on the page when the switch fails", async () => {
    const { fixture, activate } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), "navigate");
    activate.mockRejectedValueOnce(
      new AppError(500, "network.unreachable", "raw unreachable"),
    );
    menuItems()[0]?.click();
    await fixture.whenStable();
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe("ShellComponent connection switch errors", () => {
  it("shows a failed switch through app-error-message and clears it on retry", async () => {
    const activate = vi.fn(() => Promise.resolve());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: "inbox", children: [] }]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub({
            items: () => [
              { id: "a", name: "Work", active: false },
              { id: "b", name: "Home", active: true },
            ],
            activeName: () => "Home",
            activate,
          }),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    const openAndPick = () => {
      fixture.detectChanges();
      (
        fixture.nativeElement.querySelector("button.connection") as HTMLElement
      ).click();
      fixture.detectChanges();
      document.querySelector<HTMLElement>("[mat-menu-item]")?.click();
    };
    activate.mockRejectedValueOnce(
      new AppError(500, "network.unreachable", "raw unreachable"),
    );
    openAndPick();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      fixture.nativeElement
        .querySelector("app-error-message")
        ?.textContent?.trim(),
    ).toBe("Can't reach the local backend.");

    openAndPick();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("app-error-message")).toBeNull();
  });
});

describe("ShellComponent connection switch errors on reload", () => {
  it("clears a failed switch when the connections reload", async () => {
    const revision = signal(0);
    const activate = vi.fn(() =>
      Promise.reject(new AppError(500, "network.unreachable", "raw")),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub({
            items: () => [{ id: "a", name: "Work", active: false }],
            activeName: () => "Home",
            revision,
            activate,
          }),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector("button.connection") as HTMLElement
    ).click();
    fixture.detectChanges();
    document.querySelector<HTMLElement>("[mat-menu-item]")?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector("app-error-message"),
    ).not.toBeNull();

    revision.set(1);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("app-error-message")).toBeNull();
  });
});

describe("ShellComponent connection switch errors on navigation", () => {
  it("clears a failed switch when a navigation ends", async () => {
    const activate = vi.fn(() =>
      Promise.reject(new AppError(500, "network.unreachable", "raw")),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: "away", children: [] }]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub({
            items: () => [{ id: "a", name: "Work", active: false }],
            activeName: () => "Home",
            activate,
          }),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector("button.connection") as HTMLElement
    ).click();
    fixture.detectChanges();
    document.querySelector<HTMLElement>("[mat-menu-item]")?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector("app-error-message"),
    ).not.toBeNull();

    await TestBed.inject(Router).navigateByUrl("/away");
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("app-error-message")).toBeNull();
  });
});

describe("ShellComponent switcher load error", () => {
  it("shows switcher load errors and sets a fallback aria-label when activeName is empty", () => {
    const error = signal<AppError | undefined>(
      new AppError(500, "network.unreachable", "down"),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub({ error }),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector(
      "button.connection",
    ) as HTMLButtonElement;
    expect(trigger.getAttribute("aria-label")).toBe("Connections");
    expect(
      fixture.nativeElement
        .querySelector("app-error-message")
        ?.textContent?.trim(),
    ).toBe("Can't reach the local backend.");
  });
});

describe("ShellComponent connection switch errors on navigation", () => {
  it("clears a failed switch when the user navigates", async () => {
    const activate = vi.fn(() =>
      Promise.reject(new AppError(500, "network.unreachable", "raw")),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: "other", children: [] }]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub({
            items: () => [{ id: "a", name: "Work", active: false }],
            activeName: () => "Home",
            activate,
          }),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector("button.connection") as HTMLElement
    ).click();
    fixture.detectChanges();
    document.querySelector<HTMLElement>("[mat-menu-item]")?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector("app-error-message"),
    ).not.toBeNull();

    await TestBed.inject(Router).navigateByUrl("/other");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("app-error-message")).toBeNull();
  });
});

describe("ShellComponent list error on the connections page", () => {
  it("leaves the list error to the connections page", async () => {
    const error = signal<AppError | undefined>(
      new AppError(500, "network.unreachable", "down"),
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: "connections", children: [] },
          { path: "other", children: [] },
        ]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub({ error }),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    const router = TestBed.inject(Router);
    await router.navigateByUrl("/other");
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector("app-error-message"),
    ).not.toBeNull();
    await router.navigateByUrl("/connections");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("app-error-message")).toBeNull();
  });
});

describe("ShellComponent back link slot", () => {
  it("shows the back link registered in TopBar and clears it", () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: shellSwitcherStub(),
        },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    const topBar = TestBed.inject(TopBar);
    topBar.setBack({
      label: "Back to Inbox",
      shortcut: "Esc",
      route: "/inbox",
    });
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector(
      "a.back-link",
    ) as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/inbox");
    expect(link.textContent).toContain("Back to Inbox");
    expect(link.textContent).toContain("Esc");

    topBar.setBack(undefined);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("a.back-link")).toBeNull();
  });
});
