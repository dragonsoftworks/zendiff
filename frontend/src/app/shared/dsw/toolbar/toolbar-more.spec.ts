// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { MockInstance } from "vitest";
import { ButtonDirective } from "../button/button";
import { DSW_MENU } from "../menu/menu.component";
import { DSW_POPOVER } from "../popover/popover";
import { element, found } from "../../util/dom.testing";
import { DSW_TOOLBAR } from "./toolbar.component";

@Component({
  imports: [DSW_TOOLBAR, DSW_MENU, DSW_POPOVER, ButtonDirective],
  template: `
    <dsw-toolbar class="bar" [attr.aria-label]="label" width="40">
      <button
        dswToolbarItem
        dswButton="quiet"
        class="bold"
        type="button"
        data-width="60"
        [pressed]="bold()"
        (click)="bold.set(!bold())"
      >
        {{ label }}
      </button>
      <button
        dswToolbarItem
        dswButton="quiet"
        class="menu-trigger"
        type="button"
        data-width="60"
        [dswMenuTriggerFor]="menu"
        [dswMenuTriggerData]="{ $implicit: label }"
        (dswMenuOpened)="opened.set(opened() + 1)"
        (dswMenuClosed)="closed.set(closed() + 1)"
      >
        {{ label }}
      </button>
      <button
        dswToolbarItem
        dswButton="quiet"
        class="popover-trigger"
        type="button"
        data-width="60"
        [dswPopoverTrigger]="panel"
      >
        {{ label }}
      </button>
    </dsw-toolbar>
    <ng-template #menu let-name>
      <dsw-menu class="own-menu">
        <button dswMenuItem class="own-item" type="button">{{ name }}</button>
      </dsw-menu>
    </ng-template>
    <ng-template #panel dswPopover>
      <button dswButton class="own-field" type="button">{{ label }}</button>
    </ng-template>
  `,
})
class FoldedToolbar {
  readonly label = "x";
  readonly bold = signal(true);
  readonly opened = signal(0);
  readonly closed = signal(0);
}

let measure: MockInstance<HTMLElement["getBoundingClientRect"]>;

beforeEach(() => {
  // jsdom has no layout: every item is wider than the bar, so all of them fold.
  measure = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      const width = Number(
        this.getAttribute("width") ?? this.getAttribute("data-width"),
      );
      return new DOMRect(0, 0, width, 32);
    });
});

afterEach(() => {
  vi.restoreAllMocks();
  document.querySelector(".cdk-overlay-container")?.remove();
});

describe("DswToolbar folded triggers and toggles", () => {
  async function renderFolded() {
    const fixture = TestBed.createComponent(FoldedToolbar);
    await fixture.whenStable();
    const el = element(fixture.nativeElement);
    const stable = async (): Promise<void> => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const more = found(el, "dsw-toolbar .more", HTMLButtonElement);
    more.click();
    await stable();
    const row = (index: number): HTMLButtonElement => {
      const button = document.querySelectorAll("dsw-menu [dswMenuItem]")[index];
      if (!(button instanceof HTMLButtonElement))
        throw new Error(`no row ${index}`);
      return button;
    };
    return { el, host: fixture.componentInstance, more, row, stable };
  }

  it("shows pressed as a checked item that follows the toggle", async () => {
    const { host, more, row, stable } = await renderFolded();
    expect(row(0).getAttribute("role")).toBe("menuitemcheckbox");
    expect(row(0).getAttribute("aria-checked")).toBe("true");
    host.bold.set(false);
    await stable();
    expect(row(0).getAttribute("aria-checked")).toBe("false");
    row(0).click();
    await stable();
    expect(host.bold()).toBe(true);
    more.click();
    await stable();
    expect(row(0).getAttribute("aria-checked")).toBe("true");
  });

  it("opens a folded menu beside its row, never from the hidden trigger", async () => {
    const { el, host, more, row, stable } = await renderFolded();
    expect(row(1).getAttribute("aria-haspopup")).toBe("menu");
    row(1).click();
    await stable();
    expect(row(1).getAttribute("aria-expanded")).toBe("true");
    expect(
      found(el, ".menu-trigger", HTMLElement).getAttribute("aria-expanded"),
    ).toBe("false");
    expect(host.opened()).toBe(1);
    const own = found(document, ".own-menu .own-item", HTMLButtonElement);
    expect(own.textContent.trim()).toBe("x");
    own.click();
    await stable();
    expect(host.closed()).toBe(1);
    expect(document.querySelector("dsw-menu")).toBeNull();
    expect(document.activeElement).toBe(more);
  });

  it("opens a folded popover at More and returns focus there", async () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(10);
    const { el, more, row, stable } = await renderFolded();
    expect(row(2).getAttribute("aria-haspopup")).toBe("dialog");
    measure.mockClear();
    row(2).click();
    await stable();
    expect(measure.mock.contexts).toContain(more);
    expect(measure.mock.contexts).not.toContain(
      found(el, ".popover-trigger", HTMLElement),
    );
    const field = found(document, "dsw-popover .own-field", HTMLElement);
    expect(document.querySelector("dsw-menu")).toBeNull();
    expect(document.activeElement).toBe(field);
    field.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await stable();
    expect(document.querySelector("dsw-popover")).toBeNull();
    expect(document.activeElement).toBe(more);
  });
});
