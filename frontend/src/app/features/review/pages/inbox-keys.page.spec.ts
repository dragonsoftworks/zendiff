import {
  CdkFixedSizeVirtualScroll,
  CdkVirtualScrollViewport,
} from "@angular/cdk/scrolling";
import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { By } from "@angular/platform-browser";
import { Router } from "@angular/router";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { SyncStatus } from "../../../core/shell/sync-status";
import {} from "./inbox.page";
import { setup, key, stubScrollTo } from "./inbox.page.testing";

let restoreScrollTo: () => void;
beforeEach(() => {
  restoreScrollTo = stubScrollTo();
});
afterEach(() => {
  restoreScrollTo();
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

  it("moves focus from the filter onto the rows on ArrowDown, keeping the selection", async () => {
    const { fixture, facade } = await setup();
    const input = fixture.nativeElement.querySelector(
      "input",
    ) as HTMLInputElement;
    const list = fixture.nativeElement.querySelector(
      "[role='listbox']",
    ) as HTMLElement;
    input.focus();
    expect(key(input, { key: "ArrowDown" }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(list);
    expect(facade.selectedId()).toBe(1);
    key(list, { key: "ArrowDown" });
    expect(facade.selectedId()).toBe(2);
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
    key(document.body, { key: "k", ctrlKey: true, altKey: true });
    key(document.body, { key: "k", metaKey: true, altKey: true });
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
      "↑/↓ j/k Navigate · Enter/o Open · / Filter · r Refresh",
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
  it("opens the review route on Enter and o, and ignores shortcuts in overlays or other inputs", async () => {
    const { fixture, facade } = await setup();
    const refreshSpy = vi.spyOn(facade, "refresh");
    const navigateSpy = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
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
      expect(navigateSpy).not.toHaveBeenCalled();

      key(document.body, { key: "ArrowDown" });
      key(document.body, { key: "o" });
      key(document.body, { key: "Enter" });
      const toggle = fixture.nativeElement.querySelector(
        "mat-button-toggle button",
      ) as HTMLButtonElement;
      key(toggle, { key: "Enter" });
      expect(clicks).toEqual([]);
      expect(navigateSpy).toHaveBeenCalledTimes(2);
      expect(navigateSpy).toHaveBeenNthCalledWith(1, ["/review", "r1", 2]);
      expect(navigateSpy).toHaveBeenNthCalledWith(2, ["/review", "r1", 2]);
    } finally {
      menu.remove();
      otherInput.remove();
      clickSpy.mockRestore();
      fixture.destroy();
    }
  });
});

describe("InboxPage o and Enter with nothing selected", () => {
  it("does not prevent default on o or Enter when no row is selected", async () => {
    const { facade } = await setup();
    facade.setText("no-such-row");
    expect(facade.selected()).toBeUndefined();
    expect(key(document.body, { key: "o" }).defaultPrevented).toBe(false);
    expect(key(document.body, { key: "Enter" }).defaultPrevented).toBe(false);
  });
});

describe("InboxPage scroll preservation", () => {
  it("saves the viewport scroll offset and selection on destroy and restores them when recreated", async () => {
    const { fixture, facade, viewport } = await setup();
    key(document.body, { key: "ArrowDown" });
    expect(facade.selectedId()).toBe(2);
    vi.spyOn(viewport, "measureScrollOffset").mockReturnValue(176);
    fixture.destroy();
    expect(facade.scrollOffset()).toBe(176);

    const scrollToOffset = vi
      .spyOn(CdkVirtualScrollViewport.prototype, "scrollToOffset")
      .mockImplementation(() => undefined);
    try {
      const { InboxPage } = await import("./inbox.page");
      const restored = TestBed.createComponent(InboxPage);
      restored.detectChanges();
      await restored.whenStable();
      expect(facade.selectedId()).toBe(2);
      expect(scrollToOffset).toHaveBeenCalledWith(176);
      restored.destroy();
    } finally {
      scrollToOffset.mockRestore();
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
    expect(document.body.textContent).toContain("Open pull request");
    expect(document.body.textContent).toContain(
      "Mark file viewed / not viewed",
    );
    dialog.closeAll();
  });
});

describe("InboxPage list keys", () => {
  it("moves the selection with j and k", async () => {
    const { facade } = await setup();
    key(document.body, { key: "j" });
    key(document.body, { key: "j" });
    expect(facade.selectedId()).toBe(3);
    key(document.body, { key: "k" });
    expect(facade.selectedId()).toBe(2);
  });

  it("moves focus from the first row back to the filter on ArrowUp and k", async () => {
    const { fixture, facade } = await setup();
    const input = fixture.nativeElement.querySelector(
      "input",
    ) as HTMLInputElement;
    document.body.appendChild(fixture.nativeElement);
    expect(key(document.body, { key: "ArrowUp" }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input);
    input.blur();
    key(document.body, { key: "k" });
    expect(document.activeElement).toBe(input);
    expect(facade.selectedId()).toBe(1);
    fixture.nativeElement.remove();
  });

  it("keeps j and k as text while typing in the filter", async () => {
    const { fixture, facade } = await setup();
    const input = fixture.nativeElement.querySelector(
      "input",
    ) as HTMLInputElement;
    input.focus();
    expect(key(input, { key: "j" }).defaultPrevented).toBe(false);
    expect(key(input, { key: "k" }).defaultPrevented).toBe(false);
    expect(facade.selectedId()).toBe(1);
  });
});
