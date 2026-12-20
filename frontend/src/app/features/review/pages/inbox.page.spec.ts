import {
  CdkFixedSizeVirtualScroll,
  CdkVirtualScrollViewport,
} from "@angular/cdk/scrolling";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { By } from "@angular/platform-browser";
import { of } from "rxjs";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { SyncStatus } from "../../../core/shell/sync-status";
import { PULL_REQUEST_SOURCE, ReviewFacade } from "../data/review.facade";
import type { PullRequest } from "../data/review.facade";
import { InboxPage } from "./inbox.page";

function pr(id: number, mine: boolean, now: number): PullRequest {
  return {
    id,
    title: id === 5 ? "Fix login" : `Change ${id}`,
    draft: false,
    repo: "web",
    author: "Ann",
    target: "main",
    source: `fix/${id}`,
    comments: 0,
    updatedAt: new Date(now - 5 * 60_000).toISOString(),
    mine,
    url: `https://example.test/${id}`,
  };
}

interface Setup {
  fixture: ComponentFixture<InboxPage>;
  facade: ReviewFacade;
  footer: FooterStatus;
  list: HTMLElement;
  viewport: CdkVirtualScrollViewport;
}

async function setup(): Promise<Setup> {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: PULL_REQUEST_SOURCE,
        useValue: (now: number) =>
          of(
            [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((id) =>
              pr(id, id % 2 === 0, now),
            ),
          ),
      },
      {
        provide: ConnectionSwitcher,
        useValue: {
          activeId: signal("c1"),
          activeName: signal("Acme"),
          activeConnection: signal(undefined),
          revision: signal(0),
        },
      },
    ],
  });
  const facade = TestBed.inject(ReviewFacade);
  const footer = TestBed.inject(FooterStatus);
  const fixture = TestBed.createComponent(InboxPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  const viewportDebug = fixture.debugElement.query(
    By.directive(CdkVirtualScrollViewport),
  );
  return {
    fixture,
    facade,
    footer,
    list: viewportDebug.nativeElement as HTMLElement,
    viewport: viewportDebug.componentInstance as CdkVirtualScrollViewport,
  };
}

function key(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

describe("InboxPage", () => {
  it("narrows the rows as the filter text is typed", async () => {
    const { fixture, facade } = await setup();
    const input = fixture.nativeElement.querySelector(
      "input",
    ) as HTMLInputElement;
    input.value = "login";
    input.dispatchEvent(new Event("input"));
    expect(facade.rows().map((row) => row.id)).toEqual([5]);
  });

  it("switches the quick filter with the toggle and exposes an h1 heading", async () => {
    const { fixture, facade } = await setup();
    expect(fixture.nativeElement.querySelector("h1")?.textContent).toContain(
      "Open pull requests (10)",
    );
    const toggles = fixture.nativeElement.querySelectorAll(
      "mat-button-toggle button",
    ) as NodeListOf<HTMLButtonElement>;
    toggles[1]?.click();
    fixture.detectChanges();
    expect(facade.rows().map((row) => row.id)).toEqual([2, 4, 6, 8, 10]);
    toggles[0]?.click();
    expect(facade.rows()).toHaveLength(10);
  });

  it("selects a clicked row and renders a plain external anchor without target", async () => {
    const { fixture, facade, list, viewport } = await setup();
    viewport.checkViewportSize();
    fixture.detectChanges();
    const focus = vi.spyOn(list, "focus");
    const row = fixture.nativeElement.querySelectorAll(
      ".row",
    )[2] as HTMLElement;
    const link = row.querySelector("a.open-link") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("https://example.test/3");
    expect(link.hasAttribute("target")).toBe(false);
    expect(link.getAttribute("aria-label")).toBe(
      "Open pull request #3 in browser",
    );
    const press = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
    row.dispatchEvent(press);
    row.click();
    expect(press.defaultPrevented).toBe(false);
    expect(focus).not.toHaveBeenCalled();
    expect(facade.selectedId()).toBe(3);
  });
});

function withStubbedScrollTo(run: () => Promise<void>): Promise<void> {
  const original = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "scrollTo",
  );
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value: vi.fn(),
  });
  return run().finally(() => {
    if (original) {
      Object.defineProperty(HTMLElement.prototype, "scrollTo", original);
    } else {
      delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo;
    }
  });
}

describe("InboxPage formatting", () => {
  it("formats counts with DecimalPipe in the inbox header and comment count", async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (now: number) =>
            of(
              Array.from({ length: 1000 }, (_, i) => ({
                ...pr(i + 1, true, now),
                comments: i === 0 ? 1234 : 0,
              })),
            ),
        },
        {
          provide: ConnectionSwitcher,
          useValue: {
            activeId: signal("c1"),
            activeName: signal("Acme"),
            activeConnection: signal(undefined),
            revision: signal(0),
          },
        },
      ],
    });
    await withStubbedScrollTo(async () => {
      const fixture = TestBed.createComponent(InboxPage);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const viewport = fixture.debugElement.query(
        By.directive(CdkVirtualScrollViewport),
      ).componentInstance as CdkVirtualScrollViewport;
      viewport.checkViewportSize();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector("h1")?.textContent).toContain(
        "Open pull requests (1,000)",
      );
      expect(
        fixture.nativeElement.querySelector("mat-button-toggle")?.textContent,
      ).toContain("(1,000)");
      expect(fixture.nativeElement.textContent).toContain("1,234 comments");
    });
  });
});

describe("InboxPage keys", () => {
  it("moves selection from document keys even when viewport is unfocused", async () => {
    const { fixture, facade } = await setup();
    expect(facade.selectedId()).toBe(1);
    expect(key(document.body, { key: "ArrowDown" }).defaultPrevented).toBe(
      true,
    );
    expect(facade.selectedId()).toBe(2);
    key(document.body, { key: "ArrowUp" });
    key(document.body, { key: "ArrowUp" });
    expect(facade.selectedId()).toBe(1);
    const toggle = fixture.nativeElement.querySelector(
      "mat-button-toggle button",
    ) as HTMLButtonElement;
    expect(key(toggle, { key: "ArrowDown" }).defaultPrevented).toBe(false);
    expect(facade.selectedId()).toBe(1);
  });

  it("jumps with Home/End and pages by visible rows minus one", async () => {
    const { fixture, facade, viewport } = await setup();
    key(document.body, { key: "End" });
    expect(facade.selectedId()).toBe(10);
    key(document.body, { key: "Home" });
    expect(facade.selectedId()).toBe(1);
    const rowHeight = fixture.debugElement
      .query(By.directive(CdkFixedSizeVirtualScroll))
      .injector.get(CdkFixedSizeVirtualScroll).itemSize;
    vi.spyOn(viewport, "getViewportSize").mockReturnValue(rowHeight * 4);
    key(document.body, { key: "PageDown" });
    expect(facade.selectedId()).toBe(4);
    key(document.body, { key: "PageUp" });
    expect(facade.selectedId()).toBe(1);
  });
});

describe("InboxPage filter keys", () => {
  it("clears a non-empty filter on Escape even when input is unfocused", async () => {
    const { fixture, facade } = await setup();
    const input = fixture.nativeElement.querySelector(
      "input",
    ) as HTMLInputElement;
    document.body.appendChild(fixture.nativeElement);
    key(document.body, { key: "/" });
    expect(document.activeElement).toBe(input);
    input.blur();
    key(document.body, { key: "k", ctrlKey: true });
    expect(document.activeElement).toBe(input);
    input.blur();
    key(document.body, { key: "/", ctrlKey: true });
    key(document.body, { key: "/", metaKey: true });
    key(document.body, { key: "/", altKey: true });
    expect(document.activeElement).not.toBe(input);

    const otherInput = document.createElement("input");
    document.body.appendChild(otherInput);
    facade.setText("login");
    key(otherInput, { key: "Escape" });
    expect(facade.text()).toBe("login");
    otherInput.remove();

    key(document.body, { key: "Escape" });
    expect(facade.text()).toBe("");
    facade.setText("login");
    key(input, { key: "Escape" });
    expect(facade.text()).toBe("");
    expect(document.activeElement).not.toBe(input);
    fixture.nativeElement.remove();
  });
});

describe("InboxPage shortcuts and footer", () => {
  it("shows the selected PR URL in the footer and updates hints and sync source", async () => {
    const { fixture, facade, footer } = await setup();
    const hints = TestBed.inject(ShortcutHints);
    const sync = TestBed.inject(SyncStatus);
    expect(footer.text()).toBe("https://example.test/1");
    key(document.body, { key: "ArrowDown" });
    expect(footer.text()).toBe("https://example.test/2");
    expect(hints.hints()).toBe(
      "↑/↓ Navigate · Enter/o Open in browser · / Filter · r Refresh",
    );
    expect(sync.available()).toBe(true);
    const reload = vi.spyOn(facade, "refresh");
    sync.refresh();
    expect(reload).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(footer.text()).toBe("");
    expect(hints.hints()).toBe("");
    expect(sync.available()).toBe(false);
  });
});

describe("InboxPage open and ignore shortcuts", () => {
  it("opens the selected PR URL on o and Enter and ignores shortcuts in overlays or other inputs", async () => {
    const { fixture, facade } = await setup();
    const refreshSpy = vi.spyOn(facade, "refresh");
    const clicks: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clicks.push(this.href);
      });
    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    const menuBtn = document.createElement("button");
    menu.appendChild(menuBtn);
    document.body.appendChild(menu);
    const otherInput = document.createElement("input");
    document.body.appendChild(otherInput);
    try {
      key(menuBtn, { key: "r" });
      key(menuBtn, { key: "o" });
      key(otherInput, { key: "r" });
      key(document.body, { key: "r", ctrlKey: true });
      key(document.body, { key: "o", metaKey: true });
      expect(refreshSpy).not.toHaveBeenCalled();
      expect(clicks).toEqual([]);

      key(document.body, { key: "ArrowDown" });
      key(document.body, { key: "o" });
      key(document.body, { key: "Enter" });
      const toggle = fixture.nativeElement.querySelector(
        "mat-button-toggle button",
      ) as HTMLButtonElement;
      key(toggle, { key: "Enter" });
      expect(clicks).toEqual([
        "https://example.test/2",
        "https://example.test/2",
      ]);
    } finally {
      menu.remove();
      otherInput.remove();
      clickSpy.mockRestore();
      fixture.destroy();
    }
  });
});

describe("InboxPage shortcut sheet", () => {
  it("opens the shortcut sheet dialog on ? outside text inputs", async () => {
    const { fixture } = await setup();
    const dialog = TestBed.inject(MatDialog);
    const input = fixture.nativeElement.querySelector(
      "input",
    ) as HTMLInputElement;
    key(input, { key: "?" });
    expect(dialog.openDialogs).toHaveLength(0);
    key(document.body, { key: "?" });
    fixture.detectChanges();
    expect(dialog.openDialogs).toHaveLength(1);
    expect(document.body.textContent).toContain("Enter / o");
    dialog.closeAll();
  });
});
