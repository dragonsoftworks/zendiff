import {
  CdkFixedSizeVirtualScroll,
  CdkVirtualScrollViewport,
} from "@angular/cdk/scrolling";
import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { signal } from "@angular/core";
import { of } from "rxjs";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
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
      { provide: ConnectionSwitcher, useValue: { activeId: signal("c1") } },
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

  it("switches the quick filter with the toggle", async () => {
    const { fixture, facade } = await setup();
    const toggles = fixture.nativeElement.querySelectorAll(
      "mat-button-toggle button",
    ) as NodeListOf<HTMLButtonElement>;
    toggles[1]?.click();
    fixture.detectChanges();
    expect(facade.rows().map((row) => row.id)).toEqual([2, 4, 6, 8, 10]);
    toggles[0]?.click();
    expect(facade.rows()).toHaveLength(10);
  });

  it("selects a clicked row and leaves its focus to the browser (no focus ring)", async () => {
    const { fixture, facade, list, viewport } = await setup();
    viewport.checkViewportSize();
    fixture.detectChanges();
    const focus = vi.spyOn(list, "focus");
    const row = fixture.nativeElement.querySelectorAll(
      ".row",
    )[2] as HTMLElement;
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

describe("InboxPage keys", () => {
  it("moves the selection with the arrow keys and clamps at the ends", async () => {
    const { facade, list } = await setup();
    expect(facade.selectedId()).toBe(1);
    expect(key(list, { key: "ArrowDown" }).defaultPrevented).toBe(true);
    expect(facade.selectedId()).toBe(2);
    key(list, { key: "ArrowUp" });
    key(list, { key: "ArrowUp" });
    expect(facade.selectedId()).toBe(1);
  });

  it("jumps to the first and last row with Home and End", async () => {
    const { facade, list } = await setup();
    key(list, { key: "End" });
    expect(facade.selectedId()).toBe(10);
    key(list, { key: "Home" });
    expect(facade.selectedId()).toBe(1);
  });

  it("pages by the visible rows minus one", async () => {
    const { fixture, facade, list, viewport } = await setup();
    const rowHeight = fixture.debugElement
      .query(By.directive(CdkFixedSizeVirtualScroll))
      .injector.get(CdkFixedSizeVirtualScroll).itemSize;
    vi.spyOn(viewport, "getViewportSize").mockReturnValue(rowHeight * 4);
    key(list, { key: "PageDown" });
    expect(facade.selectedId()).toBe(4);
    key(list, { key: "PageUp" });
    expect(facade.selectedId()).toBe(1);
  });

  it("keeps the selection on Enter and ignores other keys", async () => {
    const { facade, list } = await setup();
    key(list, { key: "ArrowDown" });
    expect(key(list, { key: "Enter" }).defaultPrevented).toBe(true);
    expect(facade.selectedId()).toBe(2);
    expect(key(list, { key: "a" }).defaultPrevented).toBe(false);
    expect(facade.selectedId()).toBe(2);
  });
});

describe("InboxPage shortcuts", () => {
  it("focuses the filter on / and Ctrl+K and clears it on Escape", async () => {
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
    key(document.body, { key: "k", metaKey: true });
    expect(document.activeElement).toBe(input);
    facade.setText("login");
    key(input, { key: "Escape" });
    expect(facade.text()).toBe("");
    expect(document.activeElement).not.toBe(input);
    fixture.nativeElement.remove();
  });

  it("shows the selected PR URL in the footer and clears it on destroy", async () => {
    const { fixture, facade, footer, list } = await setup();
    expect(footer.text()).toBe("https://example.test/1");
    key(list, { key: "ArrowDown" });
    expect(footer.text()).toBe("https://example.test/2");
    facade.setText("no such pull request");
    expect(footer.text()).toBe(facade.statusMessage());
    fixture.destroy();
    expect(footer.text()).toBe("");
  });

  it("sets the shortcut hints and sync source, and clears them on destroy", async () => {
    const { fixture, facade } = await setup();
    const hints = TestBed.inject(ShortcutHints);
    const sync = TestBed.inject(SyncStatus);
    expect(hints.hints()).toContain("Enter open");
    expect(sync.available()).toBe(true);
    expect(sync.loadedAt()).toBe(facade.loadedAt());
    const reload = vi.spyOn(facade, "refresh");
    sync.refresh();
    expect(reload).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(hints.hints()).toBe("");
    expect(sync.available()).toBe(false);
  });
});

describe("InboxPage action shortcuts", () => {
  it("opens the selected PR URL on o", async () => {
    const { list } = await setup();
    const clicks: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clicks.push(this.href);
      });
    try {
      key(list, { key: "ArrowDown" });
      key(document.body, { key: "o" });
      expect(clicks).toEqual(["https://example.test/2"]);
    } finally {
      clickSpy.mockRestore();
    }
  });

  it("ignores r and o when a modifier key is held", async () => {
    const { facade } = await setup();
    const refreshSpy = vi.spyOn(facade, "refresh");
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    try {
      key(document.body, { key: "r", ctrlKey: true });
      key(document.body, { key: "r", altKey: true });
      key(document.body, { key: "o", ctrlKey: true });
      key(document.body, { key: "o", metaKey: true });
      expect(refreshSpy).not.toHaveBeenCalled();
      expect(clickSpy).not.toHaveBeenCalled();
    } finally {
      clickSpy.mockRestore();
    }
  });
});
