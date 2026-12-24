// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component, ErrorHandler, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { DSW_TOOLBAR, DswToolbarComponent } from "./toolbar.component";
import { ButtonDirective } from "../button/button";
import { IconComponent } from "../icon/icon.component";
import { element, found } from "../../util/dom.testing";

@Component({
  imports: [DSW_TOOLBAR, ButtonDirective, IconComponent],
  template: `
    <dsw-toolbar
      class="bar"
      aria-label="Editor"
      i18n-aria-label="@@dsw.toolbar.spec.editor"
    >
      <dsw-toolbar-group class="g1">
        <button
          dswToolbarItem
          dswButton="quiet"
          size="md"
          icon
          type="button"
          aria-label="Undo"
          i18n-aria-label="@@dsw.toolbar.spec.undo"
          class="i1"
          data-width="32"
          (click)="clicks.set(clicks() + 1)"
        >
          <svg appIcon name="undo"></svg>
        </button>
        <button
          dswToolbarItem
          dswButton="quiet"
          size="md"
          icon
          type="button"
          aria-label="Redo"
          i18n-aria-label="@@dsw.toolbar.spec.redo"
          class="i2"
          data-width="32"
        >
          <svg appIcon name="redo"></svg>
        </button>
      </dsw-toolbar-group>
      <dsw-toolbar-group class="g2">
        <button
          dswToolbarItem
          dswButton="quiet"
          size="md"
          icon
          type="button"
          aria-label="Copy"
          i18n-aria-label="@@dsw.toolbar.spec.copy"
          class="i3"
          data-width="32"
          (click)="clicks.set(clicks() + 1)"
        >
          <svg appIcon name="copy"></svg>
        </button>
        <button
          dswToolbarItem
          dswButton="quiet"
          size="md"
          icon
          type="button"
          aria-label="Delete"
          i18n-aria-label="@@dsw.toolbar.spec.delete"
          class="i4"
          data-width="32"
          [disabled]="disabled()"
        >
          <svg appIcon name="x"></svg>
        </button>
      </dsw-toolbar-group>
    </dsw-toolbar>
  `,
})
class Host {
  readonly clicks = signal(0);
  readonly disabled = signal(false);
}

@Component({
  imports: [DSW_TOOLBAR, ButtonDirective],
  template: `<dsw-toolbar class="no-label">
    <dsw-toolbar-group>
      <button dswToolbarItem dswButton type="button">{{ label }}</button>
    </dsw-toolbar-group>
  </dsw-toolbar>`,
})
class UnlabelledToolbar {
  readonly label = "One";
}

@Component({
  imports: [DSW_TOOLBAR, ButtonDirective, IconComponent],
  template: `
    <dsw-toolbar
      class="bar"
      aria-label="Ended"
      i18n-aria-label="@@dsw.toolbar.spec.ended"
    >
      <dsw-toolbar-group>
        @for (n of [1, 2, 3]; track n) {
          <button
            dswToolbarItem
            dswButton="quiet"
            size="md"
            icon
            type="button"
            [attr.aria-label]="'Item ' + n"
            [class]="'e' + n"
            data-width="32"
          >
            <svg appIcon name="copy"></svg>
          </button>
        }
      </dsw-toolbar-group>
      <span dswToolbarEnd data-width="32">
        <button
          dswToolbarItem
          dswButton="quiet"
          size="md"
          icon
          type="button"
          aria-label="Theme"
          i18n-aria-label="@@dsw.toolbar.spec.theme"
          class="fixed"
          data-width="32"
        >
          <svg appIcon name="moon"></svg>
        </button>
      </span>
    </dsw-toolbar>
  `,
})
class EndedToolbar {}

class FakeResizeObserver implements ResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly callback: ResizeObserverCallback;
  targets: Element[] = [];
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.targets.push(target);
  }
  unobserve(target: Element): void {
    this.targets = this.targets.filter((item) => item !== target);
  }
  disconnect(): void {
    this.targets = [];
  }
  trigger(): void {
    this.callback([], this);
  }
}

function widthFromData(el: Element): number {
  if (el.classList.contains("more")) return 32;
  const raw = el.getAttribute("data-width");
  if (raw) return Number(raw);
  if (el.classList.contains("bar"))
    return Number(el.getAttribute("width") ?? 168);
  return 0;
}

function rect(width: number): DOMRect {
  return {
    width,
    height: 32,
    top: 0,
    left: 0,
    right: width,
    bottom: 32,
    x: 0,
    y: 0,
    toJSON: () => ({ width, height: 32, top: 0, left: 0, right: width }),
  };
}

async function render(): Promise<{
  fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  el: HTMLElement;
  host: Host;
  observer: FakeResizeObserver;
  stable: () => Promise<void>;
}> {
  const fixture = TestBed.createComponent(Host);
  const host = fixture.componentInstance;
  await fixture.whenStable();
  fixture.detectChanges();
  const el = element(fixture.nativeElement);
  const observer = FakeResizeObserver.instances.at(-1);
  if (!observer) throw new Error("no ResizeObserver");
  return {
    fixture,
    el,
    host,
    observer,
    stable: async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    },
  };
}

function setWidth(el: HTMLElement, width: number): void {
  const bar = el.querySelector<HTMLElement>("dsw-toolbar");
  if (!bar) throw new Error("no toolbar");
  bar.setAttribute("width", String(width));
}

function key(el: Element, name: string): void {
  el.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: name,
      bubbles: true,
      cancelable: true,
    }),
  );
}

function item(el: HTMLElement, selector: string): HTMLButtonElement {
  return found(el, selector, HTMLButtonElement);
}

function menuItems(): HTMLButtonElement[] {
  return [
    ...document.querySelectorAll<HTMLButtonElement>("dsw-menu [dswMenuItem]"),
  ];
}

beforeEach(() => {
  FakeResizeObserver.instances = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return rect(widthFromData(this));
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.querySelector(".cdk-overlay-container")?.remove();
});

describe("DswToolbar structure", () => {
  it("is an Angular Aria toolbar with a required aria-label and hairline group dividers", async () => {
    const { el, fixture } = await render();
    const toolbar = el.querySelector<HTMLElement>("dsw-toolbar");
    if (!toolbar) throw new Error("no toolbar");
    expect(toolbar.getAttribute("role")).toBe("toolbar");
    expect(toolbar.getAttribute("aria-label")).toBe("Editor");
    expect(toolbar.getAttribute("aria-orientation")).toBe("horizontal");
    expect(toolbar.querySelectorAll("dsw-toolbar-group")).toHaveLength(2);
    for (const group of toolbar.querySelectorAll("dsw-toolbar-group")) {
      expect(group.getAttribute("role")).toBe("group");
    }
    expect(
      fixture.debugElement.query(By.directive(DswToolbarComponent)),
    ).toBeTruthy();
    const divider = toolbar.querySelector(
      "dsw-toolbar-group.dsw-toolbar-group-divided",
    );
    expect(divider?.classList.contains("g2")).toBe(true);
    expect(toolbar.querySelector(".g1.dsw-toolbar-group-divided")).toBeNull();
    expect(toolbar.querySelector(".more")).toBeNull();
    expect(
      toolbar
        .querySelector<HTMLElement>(".i1")
        ?.classList.contains("dsw-button-quiet"),
    ).toBe(true);
  });

  it("sizes itself from the context and falls back to md", async () => {
    const { el } = await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent)
      .join("")
      .replace(/\s+/g, "");
    expect(css).toContain("var(--dsw-context-size,var(--dsw-control-md))");
    expect(css).toContain("min-block-size:var(--dsw-control-size)");
    expect(el.querySelector("dsw-toolbar")?.hasAttribute("data-dsw-size")).toBe(
      false,
    );
  });

  it("renders items as toolbar widgets and icon buttons", async () => {
    const { el } = await render();
    const toolbar = el.querySelector<HTMLElement>("dsw-toolbar");
    if (!toolbar) throw new Error("no toolbar");
    expect(toolbar.querySelector(".i1")?.hasAttribute("ngToolbarWidget")).toBe(
      true,
    );
    expect(
      toolbar.querySelector(".i1")?.classList.contains("dsw-toolbar-item"),
    ).toBe(true);
    expect(
      toolbar
        .querySelector<HTMLElement>(".i1")
        ?.classList.contains("dsw-button-icon"),
    ).toBe(true);
  });

  it("reports a toolbar without aria-label in dev mode", async () => {
    const handleError = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: ErrorHandler, useValue: { handleError } }],
    });
    const fixture = TestBed.createComponent(UnlabelledToolbar);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(handleError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("aria-label"),
      }),
    );
  });
});

describe("DswToolbar keyboard", () => {
  it("uses roving tabindex with arrows, Home and End from Angular Aria", async () => {
    const { el, stable } = await render();
    const items = [
      ...el.querySelectorAll<HTMLButtonElement>("[dswToolbarItem]"),
    ];
    expect(items.map((node) => node.getAttribute("tabindex"))).toEqual([
      "0",
      "-1",
      "-1",
      "-1",
    ]);
    items[0]?.focus();
    key(items[0] ?? el, "ArrowRight");
    expect(document.activeElement).toBe(items[1]);
    key(items[1] ?? el, "ArrowRight");
    expect(document.activeElement).toBe(items[2]);
    key(items[2] ?? el, "ArrowLeft");
    expect(document.activeElement).toBe(items[1]);
    key(items[1] ?? el, "End");
    expect(document.activeElement).toBe(items[3]);
    key(items[3] ?? el, "Home");
    expect(document.activeElement).toBe(items[0]);
    await stable();
    expect(items[1]?.getAttribute("tabindex")).toBe("-1");
    expect(items[0]?.getAttribute("tabindex")).toBe("0");
  });

  it("orders keyboard navigation across groups", async () => {
    const { el } = await render();
    const i2 = item(el, ".i2");
    const i3 = item(el, ".i3");
    const i4 = item(el, ".i4");
    i2.focus();
    key(i2, "ArrowRight");
    expect(document.activeElement).toBe(i3);
    key(i3, "ArrowRight");
    expect(document.activeElement).toBe(i4);
    expect(
      document.activeElement
        ?.closest("dsw-toolbar-group")
        ?.classList.contains("g2"),
    ).toBe(true);
  });
});

describe("DswToolbar overflow order", () => {
  it("folds trailing items into More in order and hides empty groups and dividers", async () => {
    const { el, observer, stable } = await render();
    const items = [
      ...el.querySelectorAll<HTMLButtonElement>("[dswToolbarItem]:not(.more)"),
    ];
    setWidth(el, 140);
    observer.trigger();
    await stable();
    expect(items.map((node) => node.style.display)).toEqual([
      "",
      "",
      "none",
      "none",
    ]);
    expect(el.querySelector<HTMLElement>(".g2")?.style.display).toBe("none");
    expect(
      el
        .querySelector<HTMLElement>(".g1")
        ?.classList.contains("dsw-toolbar-group-divided"),
    ).toBe(false);
    const more = el.querySelector<HTMLButtonElement>("dsw-toolbar .more");
    if (!more) throw new Error("no More");
    expect(more.getAttribute("aria-label")).toBe("More");
    expect(more.classList.contains("dsw-button-icon")).toBe(true);
    expect(more.getAttribute("tabindex")).toBe("-1");

    more.click();
    await stable();
    expect(menuItems().map((node) => node.textContent?.trim())).toEqual([
      "Copy",
      "Delete",
    ]);
    expect(menuItems()[0]?.querySelector("svg[appIcon]")).not.toBeNull();
    more.click();
    await stable();
  });

  it("shows all items and no More when they fit", async () => {
    const { el, observer, stable } = await render();
    expect(el.querySelector("dsw-toolbar .more")).toBeNull();
    setWidth(el, 120);
    observer.trigger();
    await stable();
    expect(el.querySelector("dsw-toolbar .more")).not.toBeNull();
    setWidth(el, 168);
    observer.trigger();
    await stable();
    expect(el.querySelector("dsw-toolbar .more")).toBeNull();
    const items = [
      ...el.querySelectorAll<HTMLButtonElement>("[dswToolbarItem]"),
    ];
    expect(items.every((node) => node.style.display === "")).toBe(true);
  });
});

describe("DswToolbar focus", () => {
  it("moves focus to More when the focused item folds", async () => {
    const { el, observer, stable } = await render();
    const items = [
      ...el.querySelectorAll<HTMLButtonElement>("[dswToolbarItem]"),
    ];
    items[2]?.focus();
    expect(document.activeElement).toBe(items[2]);
    setWidth(el, 140);
    observer.trigger();
    await stable();
    const more = el.querySelector<HTMLButtonElement>("dsw-toolbar .more");
    expect(more).not.toBeNull();
    expect(document.activeElement).toBe(more);
  });

  it("moves focus off More to the last visible item when More disappears", async () => {
    const { el, observer, stable } = await render();
    setWidth(el, 140);
    observer.trigger();
    await stable();
    const more = el.querySelector<HTMLButtonElement>("dsw-toolbar .more");
    more?.focus();
    expect(document.activeElement).toBe(more);
    setWidth(el, 168);
    observer.trigger();
    await stable();
    expect(el.querySelector("dsw-toolbar .more")).toBeNull();
    expect(document.activeElement).toBe(item(el, ".i4"));
  });

  it("skips folded items with the arrow keys between the last visible item and More", async () => {
    const { el, observer, stable } = await render();
    setWidth(el, 140);
    observer.trigger();
    await stable();
    const i2 = item(el, ".i2");
    const more = item(el, "dsw-toolbar .more");
    i2.focus();
    key(i2, "ArrowRight");
    expect(document.activeElement).toBe(more);
    key(more, "ArrowLeft");
    expect(document.activeElement).toBe(i2);
  });
});

describe("DswToolbar More menu", () => {
  it("activates a folded item and marks disabled folded items in the menu", async () => {
    const { el, observer, host, stable } = await render();
    setWidth(el, 140);
    observer.trigger();
    await stable();
    item(el, "dsw-toolbar .more").click();
    await stable();
    menuItems()[0]?.click();
    await stable();
    expect(host.clicks()).toBe(1);

    host.disabled.set(true);
    await stable();
    observer.trigger();
    await stable();
    item(el, "dsw-toolbar .more").click();
    await stable();
    expect(menuItems()[1]?.getAttribute("aria-disabled")).toBe("true");
  });
});

describe("DswToolbar fixed trailing slot", () => {
  async function renderEnded(width: number): Promise<{
    el: HTMLElement;
    stable: () => Promise<void>;
  }> {
    const fixture = TestBed.createComponent(EndedToolbar);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = element(fixture.nativeElement);
    const observer = FakeResizeObserver.instances.at(-1);
    if (!observer) throw new Error("no ResizeObserver");
    setWidth(el, width);
    observer.trigger();
    const stable = async (): Promise<void> => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await stable();
    return { el, stable };
  }

  it("never folds the end item into More, and folds the others around it", async () => {
    const { el, stable } = await renderEnded(150);
    expect(item(el, ".fixed").style.display).toBe("");
    expect(item(el, ".e1").style.display).toBe("");
    expect(item(el, ".e3").style.display).toBe("none");
    const more = item(el, "dsw-toolbar .more");
    more.click();
    await stable();
    expect(menuItems().map((node) => node.textContent?.trim())).not.toContain(
      "Theme",
    );
    more.click();
  });

  it("shows no More when only the end slot would not fit", async () => {
    const { el } = await renderEnded(400);
    expect(el.querySelector("dsw-toolbar .more")).toBeNull();
    expect(item(el, ".fixed").style.display).toBe("");
  });

  it("keeps the end item in roving focus after More", async () => {
    const { el } = await renderEnded(150);
    const more = item(el, "dsw-toolbar .more");
    const fixed = item(el, ".fixed");
    fixed.focus();
    key(fixed, "ArrowLeft");
    expect(document.activeElement).toBe(more);
  });
});
