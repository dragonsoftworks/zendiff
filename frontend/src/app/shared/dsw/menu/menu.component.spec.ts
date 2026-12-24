// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-217-g6edcfa6a; rerun bin/preset.
import {
  CdkMenuItem,
  CdkMenuItemCheckbox,
  CdkMenuItemRadio,
  CdkMenuTrigger,
} from "@angular/cdk/menu";
import { Component, ErrorHandler, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { DSW_MENU, DSW_MENU_POSITIONS, DswMenuSize } from "./menu.component";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [CdkMenuItem, CdkMenuItemCheckbox, CdkMenuItemRadio, DSW_MENU],
  template: `
    <button class="trigger" type="button" [dswMenuTriggerFor]="menu">
      {{ triggerLabel }}
    </button>
    <ng-template #menu>
      <dsw-menu class="panel">
        <button
          cdkMenuItem
          dswMenuItem
          class="copy"
          icon="check"
          [hint]="hint"
          (cdkMenuItemTriggered)="clicks.set(clicks() + 1)"
        >
          {{ copy }}
        </button>
        <button
          cdkMenuItemRadio
          dswMenuItem
          class="name"
          [cdkMenuItemChecked]="by() === 'name'"
          (cdkMenuItemTriggered)="by.set('name')"
        >
          {{ name }}
        </button>
        <button
          cdkMenuItemRadio
          dswMenuItem
          class="date"
          [cdkMenuItemChecked]="by() === 'date'"
          (cdkMenuItemTriggered)="by.set('date')"
        >
          {{ date }}
        </button>
        <button
          cdkMenuItemCheckbox
          dswMenuItem
          class="wrap"
          [cdkMenuItemChecked]="wrap()"
          (cdkMenuItemTriggered)="wrap.set(!wrap())"
        >
          {{ wrapLabel }}
        </button>
        <dsw-menu-divider class="divider" />
        <button
          cdkMenuItem
          dswMenuItem="danger"
          class="delete"
          (cdkMenuItemTriggered)="deleted.set(deleted() + 1)"
        >
          {{ remove }}
        </button>
        <button cdkMenuItem dswMenuItem class="more" [dswMenuTriggerFor]="sub">
          {{ more }}
        </button>
        <button
          cdkMenuItem
          dswMenuItem
          class="off"
          [cdkMenuItemDisabled]="true"
          (cdkMenuItemTriggered)="pickedOff.set(pickedOff() + 1)"
        >
          {{ archive }}
        </button>
        <button cdkMenuItem dswMenuItem class="slot" type="button">
          <svg appIcon name="copy" class="slot-icon"></svg>
          {{ slot }}
        </button>
      </dsw-menu>
    </ng-template>
    <ng-template #sub>
      <dsw-menu class="submenu">
        <button
          cdkMenuItem
          dswMenuItem
          class="sub-item"
          (cdkMenuItemTriggered)="subPicked.set(subPicked() + 1)"
        >
          {{ subLabel }}
        </button>
      </dsw-menu>
    </ng-template>
    <button class="dense-trigger" type="button" [dswMenuTriggerFor]="denseMenu">
      {{ triggerLabel }}
    </button>
    <ng-template #denseMenu>
      <dsw-menu [size]="denseSize()" class="dense-panel">
        <button cdkMenuItem dswMenuItem class="dense-item">
          {{ copy }}
        </button>
      </dsw-menu>
    </ng-template>
  `,
})
class Host {
  readonly triggerLabel = "Open";
  readonly hint = "C";
  readonly copy = "Copy";
  readonly name = "Name";
  readonly date = "Date";
  readonly wrapLabel = "Wrap lines";
  readonly remove = "Delete";
  readonly more = "More";
  readonly archive = "Archive";
  readonly slot = "Slot";
  readonly subLabel = "Sub action";
  readonly by = signal<"name" | "date">("name");
  readonly wrap = signal(true);
  readonly clicks = signal(0);
  readonly deleted = signal(0);
  readonly pickedOff = signal(0);
  readonly subPicked = signal(0);
  readonly denseSize = signal<`${DswMenuSize}` | "">(DswMenuSize.Sm);
}

@Component({
  imports: [DSW_MENU],
  template: `
    <button class="trigger" type="button" [dswMenuTriggerFor]="menu">
      {{ label }}
    </button>
    <ng-template #menu>
      <dsw-menu class="panel">
        <button
          dswMenuItem
          class="first"
          type="button"
          (cdkMenuItemTriggered)="picked.set(picked() + 1)"
        >
          {{ label }}
        </button>
        <button dswMenuItem class="off" type="button" cdkMenuItemDisabled>
          {{ label }}
        </button>
      </dsw-menu>
    </ng-template>
  `,
})
class PlainItemHost {
  readonly label = "x";
  readonly picked = signal(0);
}

// `cdkMenuItemRadio` is written but not imported, so no CDK item stands behind the row.
@Component({
  imports: [DSW_MENU],
  template: `
    <dsw-menu>
      <button dswMenuItem cdkMenuItemRadio type="button">{{ label }}</button>
    </dsw-menu>
  `,
})
class MissingImportHost {
  readonly label = "x";
}

function key(target: Element, keyCode: number, k: string): void {
  const event = new KeyboardEvent("keydown", { key: k, bubbles: true });
  Object.defineProperty(event, "keyCode", { get: () => keyCode });
  target.dispatchEvent(event);
}

function panel(selector = "dsw-menu.panel"): HTMLElement | null {
  return document.querySelector(selector);
}

function item(cls: string): HTMLElement {
  const el = found(document, `dsw-menu.panel .${cls}`, HTMLElement);
  return el;
}

async function render(): Promise<{
  fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  trigger: HTMLElement;
  denseTrigger: HTMLElement;
  menuTrigger: CdkMenuTrigger;
  host: Host;
  stable: () => Promise<void>;
}> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const de = fixture.debugElement.query(By.css(".trigger"));
  const trigger = host(de);
  const dense = host(fixture.debugElement.query(By.css(".dense-trigger")));
  return {
    fixture,
    trigger,
    denseTrigger: dense,
    menuTrigger: de.injector.get(CdkMenuTrigger),
    host: fixture.componentInstance,
    stable: () => fixture.whenStable(),
  };
}

async function open(
  fixture: ReturnType<typeof TestBed.createComponent<Host>>,
  trigger: HTMLElement,
): Promise<void> {
  trigger.click();
  await fixture.whenStable();
  fixture.detectChanges();
}

function closeOverlays(): void {
  document.querySelector(".cdk-overlay-container")?.remove();
}

describe("Kit menu (CDK): position", () => {
  afterEach(closeOverlays);

  it("opens below the trigger, start edges aligned, and flips above when there is no room", async () => {
    const { menuTrigger } = await render();
    expect(menuTrigger.menuPosition).toEqual([...DSW_MENU_POSITIONS]);
    expect(DSW_MENU_POSITIONS[0]).toEqual({
      originX: "start",
      originY: "bottom",
      overlayX: "start",
      overlayY: "top",
    });
    expect(DSW_MENU_POSITIONS[1]).toEqual({
      originX: "start",
      originY: "top",
      overlayX: "start",
      overlayY: "bottom",
    });
  });
});

describe("Kit menu (CDK): open and close keys", () => {
  afterEach(closeOverlays);

  it("opens on ArrowDown and Enter with the first item focused, and Escape closes back to the trigger", async () => {
    const { trigger, stable } = await render();
    trigger.focus();
    key(trigger, 40, "ArrowDown");
    await stable();
    expect(panel()).not.toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(item("copy"));
    key(item("copy"), 27, "Escape");
    await stable();
    expect(panel()).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);

    key(trigger, 13, "Enter");
    await stable();
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(item("copy"));
  });
});

describe("Kit menu (CDK): navigation keys", () => {
  afterEach(closeOverlays);

  it("moves with arrows (wrapping), Home and End, and types ahead", async () => {
    const { trigger, stable } = await render();
    trigger.focus();
    key(trigger, 40, "ArrowDown");
    await stable();
    expect(document.activeElement).toBe(item("copy"));
    key(item("copy"), 40, "ArrowDown");
    expect(document.activeElement).toBe(item("name"));
    key(item("name"), 38, "ArrowUp");
    expect(document.activeElement).toBe(item("copy"));
    key(item("copy"), 38, "ArrowUp");
    expect(document.activeElement).toBe(item("slot"));
    key(item("slot"), 35, "End");
    expect(document.activeElement).toBe(item("slot"));
    key(item("slot"), 36, "Home");
    expect(document.activeElement).toBe(item("copy"));
    vi.useFakeTimers();
    key(item("copy"), 87, "w");
    vi.advanceTimersByTime(250);
    expect(document.activeElement).toBe(item("wrap"));
    key(item("wrap"), 83, "s");
    vi.advanceTimersByTime(250);
    expect(document.activeElement).toBe(item("slot"));
    vi.useRealTimers();
  });
});

describe("Kit menu (CDK): item content", () => {
  afterEach(closeOverlays);

  it("renders a menu panel of menuitems: leading icon, label, trailing hint", async () => {
    const { fixture, trigger, stable } = await render();
    await open(fixture, trigger);
    expect(panel()?.getAttribute("role")).toBe("menu");
    const copy = item("copy");
    expect(copy.getAttribute("role")).toBe("menuitem");
    const parts = [...copy.children].map((c) => c.getAttribute("class"));
    expect(parts).toEqual(["icon", "label", "hint"]);
    expect(copy.querySelector(".hint")?.textContent).toBe("C");
    expect(item("off").getAttribute("aria-disabled")).toBe("true");
    expect(item("off").getAttribute("tabindex")).toBe("-1");
    await stable();
  });

  it("gives radio and checkbox items a Check icon, marked checked only when checked", async () => {
    const { fixture, trigger, host, stable } = await render();
    await open(fixture, trigger);
    const name = item("name");
    const date = item("date");
    const wrap = item("wrap");
    expect(name.getAttribute("role")).toBe("menuitemradio");
    expect(date.getAttribute("role")).toBe("menuitemradio");
    expect(wrap.getAttribute("role")).toBe("menuitemcheckbox");
    expect(name.querySelector("svg.check")).not.toBeNull();
    expect(date.querySelector("svg.check")).not.toBeNull();
    expect(wrap.querySelector("svg.check")).not.toBeNull();
    expect(name.querySelector("svg.icon")).toBeNull();
    expect(name.getAttribute("aria-checked")).toBe("true");
    expect(date.getAttribute("aria-checked")).toBe("false");
    expect(wrap.getAttribute("aria-checked")).toBe("true");
    host.by.set("date");
    host.wrap.set(false);
    await stable();
    expect(name.getAttribute("aria-checked")).toBe("false");
    expect(date.getAttribute("aria-checked")).toBe("true");
    expect(wrap.getAttribute("aria-checked")).toBe("false");
  });
});

describe("Kit menu (CDK): item features", () => {
  afterEach(closeOverlays);

  it("draws the icon slot, danger item, divider, submenu chevron and disabled state", async () => {
    const { fixture, trigger } = await render();
    await open(fixture, trigger);
    const slot = item("slot");
    expect(slot.querySelector("svg.slot-icon")).not.toBeNull();
    expect(slot.querySelector(".label")?.textContent?.trim()).toBe("Slot");
    const danger = item("delete");
    expect(danger.classList.contains("dsw-menu-item-danger")).toBe(true);
    expect(danger.getAttribute("role")).toBe("menuitem");
    const divider = document.querySelector("dsw-menu.panel .divider");
    expect(divider?.getAttribute("role")).toBe("separator");
    expect(divider?.classList.contains("dsw-menu-divider")).toBe(true);
    const more = item("more");
    expect(more.querySelector("svg.submenu")).not.toBeNull();
    expect(more.getAttribute("aria-haspopup")).toBe("menu");
    const off = item("off");
    expect(off.classList.contains("cdk-menu-item-disabled")).toBe(true);
  });
});

describe("Kit menu (CDK): actions and sizes", () => {
  afterEach(closeOverlays);

  it("activates an item, closes the menu and ignores disabled items", async () => {
    const { fixture, trigger, host, stable } = await render();
    await open(fixture, trigger);
    item("off").click();
    await stable();
    expect(panel()).not.toBeNull();
    expect(host.pickedOff()).toBe(0);
    item("copy").click();
    await stable();
    expect(host.clicks()).toBe(1);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("opens a submenu in a nested panel and closes it", async () => {
    const { fixture, trigger, host, stable } = await render();
    await open(fixture, trigger);
    item("more").click();
    await stable();
    const submenu = panel("dsw-menu.submenu");
    expect(submenu).not.toBeNull();
    const subItem = found(document, ".sub-item", HTMLElement);
    subItem.click();
    await stable();
    expect(host.subPicked()).toBe(1);
    expect(panel("dsw-menu.submenu")).toBeNull();
    expect(panel("dsw-menu.panel")).toBeNull();
  });

  it("uses dense rows for xs/sm menus and the default otherwise", async () => {
    const { fixture, trigger, denseTrigger, stable } = await render();
    await open(fixture, trigger);
    expect(panel("dsw-menu.panel")?.classList.contains("dsw-menu-dense")).toBe(
      false,
    );
    trigger.click();
    await stable();
    await open(fixture, denseTrigger);
    const densePanel = panel("dsw-menu.dense-panel");
    expect(densePanel?.classList.contains("dsw-menu-dense")).toBe(true);
    expect(densePanel?.classList.contains("dsw-menu-sm")).toBe(true);
    expect(fixture.componentInstance.denseSize()).toBe(DswMenuSize.Sm);
  });
});

describe("Kit menu (CDK): dswMenuItem on its own", () => {
  afterEach(closeOverlays);

  it("is a menuitem with arrow keys, a disabled state and a triggered event", async () => {
    const fixture = TestBed.createComponent(PlainItemHost);
    await fixture.whenStable();
    const trigger = found(host(fixture), ".trigger", HTMLElement);
    trigger.focus();
    key(trigger, 40, "ArrowDown");
    await fixture.whenStable();
    expect(item("first").getAttribute("role")).toBe("menuitem");
    expect(document.activeElement).toBe(item("first"));
    key(item("first"), 40, "ArrowDown");
    expect(document.activeElement).toBe(item("off"));
    expect(item("off").getAttribute("aria-disabled")).toBe("true");
    item("first").click();
    await fixture.whenStable();
    expect(fixture.componentInstance.picked()).toBe(1);
    expect(panel()).toBeNull();
  });

  it("reports a CDK item directive that is written but not imported, in dev mode", async () => {
    const handleError = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: ErrorHandler, useValue: { handleError } }],
    });
    const fixture = TestBed.createComponent(MissingImportHost);
    await fixture.whenStable();
    expect(handleError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("dswMenuItem"),
      }),
    );
  });
});

@Component({
  imports: [CdkMenuItemRadio, DSW_MENU],
  template: `
    <dsw-menu>
      <button dswMenuItem type="button" class="on" [current]="on()">
        {{ label }}
      </button>
      <button
        cdkMenuItemRadio
        dswMenuItem
        type="button"
        class="radio"
        current
        [cdkMenuItemChecked]="false"
      >
        {{ label }}
      </button>
    </dsw-menu>
  `,
})
class CurrentHost {
  readonly label = "Name";
  readonly on = signal(true);
}

describe("dswMenuItem current", () => {
  it("marks the row in force and checks its end", async () => {
    const fixture = TestBed.createComponent(CurrentHost);
    await fixture.whenStable();
    const row = found(host(fixture), ".on", HTMLButtonElement);
    expect(row.getAttribute("aria-current")).toBe("true");
    expect(row.lastElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(row.querySelectorAll("svg").length).toBe(1);

    fixture.componentInstance.on.set(false);
    await fixture.whenStable();
    expect(row.hasAttribute("aria-current")).toBe(false);
    expect(row.querySelectorAll("svg").length).toBe(0);
  });

  it("leaves a radio item to its own check", async () => {
    const fixture = TestBed.createComponent(CurrentHost);
    await fixture.whenStable();
    const row = found(host(fixture), ".radio", HTMLButtonElement);
    expect(row.hasAttribute("aria-current")).toBe(false);
    expect(row.querySelectorAll("svg").length).toBe(1);
  });
});
