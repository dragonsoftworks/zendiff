import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { FooterStatus } from "./footer-status";
import { ConnectionSwitcher } from "./connection-switcher";
import { ShellComponent } from "./shell.component";
import { ShortcutHints } from "./shortcut-hints";

describe("ShellComponent", () => {
  it("shows the footer source text and follows it", () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: { items: () => [], activeName: () => "" },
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
          useValue: { items: () => [], activeName: () => "" },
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

describe("ShellComponent connection menu", () => {
  function setup() {
    const activate = vi.fn(() => Promise.resolve());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConnectionSwitcher,
          useValue: {
            items: () => [
              { id: "a", name: "Work", active: false },
              { id: "b", name: "Home", active: true },
            ],
            activeName: () => "Home",
            activate,
          },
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

  it("activates the picked connection", () => {
    const { fixture, activate } = setup();
    menuItems()[0]?.click();
    fixture.detectChanges();
    expect(activate).toHaveBeenCalledWith("a");
  });
});
