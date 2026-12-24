// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import type { DswButtonGroupValue } from "./button-group.component";
import { ButtonGroupComponent } from "./button-group.component";
import { ButtonGroupItemComponent } from "./button-group-item.component";
import { element, found } from "../../util/dom.testing";

@Component({
  imports: [
    ButtonGroupComponent,
    ButtonGroupItemComponent,
    ReactiveFormsModule,
  ],
  template: `
    <dsw-button-group
      class="single"
      [attr.aria-label]="label"
      [(value)]="single"
      (valueChange)="changes = changes + 1"
    >
      <button
        dswButtonGroupItem
        type="button"
        value="active"
        class="active"
        [count]="6"
      >
        {{ label }}
      </button>
      <button
        dswButtonGroupItem
        type="button"
        value="resolved"
        class="resolved"
        [count]="2"
      >
        {{ label }}
      </button>
      <button
        dswButtonGroupItem
        type="button"
        value="all"
        class="all"
        [count]="8"
      >
        {{ label }}
      </button>
    </dsw-button-group>

    <dsw-button-group
      class="multi"
      [attr.aria-label]="label"
      variant="toggle"
      [multiple]="true"
      [(value)]="multi"
    >
      <button
        dswButtonGroupItem
        type="button"
        value="mine"
        class="mine"
        [count]="12"
      >
        {{ label }}
      </button>
      <button dswButtonGroupItem type="button" value="review" class="review">
        {{ label }}
      </button>
    </dsw-button-group>

    <dsw-button-group
      class="disabled-item"
      [attr.aria-label]="label"
      [(value)]="disabledItem"
    >
      <button dswButtonGroupItem type="button" value="on" class="on">
        {{ label }}
      </button>
      <button
        dswButtonGroupItem
        type="button"
        value="off"
        class="off"
        [disabled]="true"
      >
        {{ label }}
      </button>
    </dsw-button-group>

    <dsw-button-group
      class="disabled-group"
      [attr.aria-label]="label"
      [disabled]="groupDisabled()"
      [(value)]="disabledGroup"
    >
      <button dswButtonGroupItem type="button" value="a" class="ga">
        {{ label }}
      </button>
      <button dswButtonGroupItem type="button" value="b" class="gb">
        {{ label }}
      </button>
    </dsw-button-group>

    <dsw-button-group
      class="form"
      [attr.aria-label]="label"
      [formControl]="control"
    >
      <button dswButtonGroupItem type="button" value="a" class="fa">
        {{ label }}
      </button>
      <button dswButtonGroupItem type="button" value="b" class="fb">
        {{ label }}
      </button>
      <button dswButtonGroupItem type="button" value="c" class="fc">
        {{ label }}
      </button>
    </dsw-button-group>

    <dsw-button-group
      class="multi-form"
      [attr.aria-label]="label"
      [multiple]="true"
      [formControl]="multiControl"
    >
      <button dswButtonGroupItem type="button" value="x" class="mx">
        {{ label }}
      </button>
      <button dswButtonGroupItem type="button" value="y" class="my">
        {{ label }}
      </button>
    </dsw-button-group>

    <dsw-button-group class="counts" [attr.aria-label]="label">
      <button
        dswButtonGroupItem
        type="button"
        value="many"
        class="many"
        [count]="1000"
      >
        {{ label }}
      </button>
      <button dswButtonGroupItem type="button" value="none" class="none">
        {{ label }}
      </button>
      <button
        dswButtonGroupItem
        type="button"
        value="zero"
        class="zero"
        [count]="0"
      >
        {{ label }}
      </button>
    </dsw-button-group>
  `,
})
class Host {
  readonly label = "Scope";
  single: DswButtonGroupValue = "all";
  multi: DswButtonGroupValue = [];
  disabledItem: DswButtonGroupValue = "on";
  readonly groupDisabled = signal(true);
  disabledGroup: DswButtonGroupValue = "a";
  changes = 0;
  readonly control = new FormControl<DswButtonGroupValue>("b");
  readonly multiControl = new FormControl<DswButtonGroupValue>(["x"]);
}

async function render(): Promise<{
  fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  el: HTMLElement;
  host: Host;
}> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = element(fixture.nativeElement);
  return { fixture, el, host: fixture.componentInstance };
}

function pick(root: ParentNode, selector: string): HTMLElement {
  return found(root, selector, HTMLElement);
}

function key(target: Element, value: string): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: value,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

describe("Button group structure and look hooks", () => {
  it("is an Aria toolbar of native toggle buttons with aria-pressed state", async () => {
    const { el } = await render();
    const group = pick(el, ".single");
    expect(group.getAttribute("role")).toBe("toolbar");
    expect(group.getAttribute("aria-orientation")).toBe("horizontal");
    expect(group.getAttribute("aria-label")).toBe("Scope");
    expect(group.getAttribute("data-variant")).toBe("segmented");
    const items = group.querySelectorAll<HTMLElement>(".dsw-button-group-item");
    expect(items).toHaveLength(3);
    expect(
      Array.from(items).map((item) => item.getAttribute("aria-pressed")),
    ).toEqual(["false", "false", "true"]);
    expect(items[0]?.getAttribute("type")).toBe("button");
  });

  it("puts the variant hook on the host and items and spaces the count per variant", async () => {
    const { el } = await render();
    expect(pick(el, ".multi").getAttribute("data-variant")).toBe("toggle");
    expect(pick(el, ".multi .mine").getAttribute("data-variant")).toBe(
      "toggle",
    );
    expect(pick(el, ".single .active .count").textContent).toBe("(6)");
    expect(pick(el, ".single .active .count").classList).toContain(
      "count-segmented",
    );
    expect(pick(el, ".multi .mine .count").textContent).toBe(" (12)");
    expect(pick(el, ".multi .mine .count").classList).not.toContain(
      "count-segmented",
    );
  });
});

describe("Button group look", () => {
  it("is a clickable box at the control's height that paints at the fill's", async () => {
    const { el } = await render();
    const item = pick(el, ".single .active");
    expect(item.querySelector(":scope > .segment .label")).not.toBeNull();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\s+/g, "");
    expect(css).toMatch(/\{[^}]*block-size:var\(--dsw-control-size\)/);
    expect(css).toMatch(
      /\.segment\[[^\]]+\]\{[^}]*block-size:calc\(var\(--dsw-control-fill\)/,
    );
  });
});

describe("Button group in a narrow place", () => {
  it("wraps its items onto another row and never scrolls sideways", async () => {
    const { el } = await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\s+/g, "");
    const group = /\{[^}]*--_button-group-pad:[^}]*\}/.exec(css)?.[0] ?? "";
    expect(group).toContain("flex-wrap:wrap");
    expect(group).not.toContain("overflow");
    expect(css).toMatch(/\{[^}]*--_item-pad:[^}]*flex:none[^}]*\}/);
    expect(pick(el, ".single .active")).not.toBeNull();
  });
});

describe("Button group selection", () => {
  it("selects one item at a time in single mode and keeps the selected one on re-click", async () => {
    const { fixture, el, host } = await render();
    const active = pick(el, ".single .active");
    const resolved = pick(el, ".single .resolved");
    const all = pick(el, ".single .all");
    expect(active.getAttribute("aria-pressed")).toBe("false");
    expect(all.getAttribute("aria-pressed")).toBe("true");

    active.click();
    fixture.detectChanges();
    expect(host.single).toBe("active");
    expect(active.getAttribute("aria-pressed")).toBe("true");
    expect(all.getAttribute("aria-pressed")).toBe("false");
    expect(host.changes).toBe(1);

    resolved.click();
    fixture.detectChanges();
    expect(host.single).toBe("resolved");
    expect(active.getAttribute("aria-pressed")).toBe("false");
    expect(resolved.getAttribute("aria-pressed")).toBe("true");
    expect(host.changes).toBe(2);

    resolved.click();
    fixture.detectChanges();
    expect(host.single).toBe("resolved");
    expect(host.changes).toBe(2);
  });

  it("toggles an array of values in multiple mode", async () => {
    const { fixture, el, host } = await render();
    const mine = pick(el, ".multi .mine");
    const review = pick(el, ".multi .review");
    expect(mine.getAttribute("aria-pressed")).toBe("false");

    review.click();
    mine.click();
    fixture.detectChanges();
    expect(host.multi).toEqual(["review", "mine"]);
    expect(mine.getAttribute("aria-pressed")).toBe("true");
    expect(review.getAttribute("aria-pressed")).toBe("true");

    review.click();
    fixture.detectChanges();
    expect(host.multi).toEqual(["mine"]);
    expect(review.getAttribute("aria-pressed")).toBe("false");

    mine.click();
    fixture.detectChanges();
    expect(host.multi).toEqual([]);
    expect(mine.getAttribute("aria-pressed")).toBe("false");
  });
});

describe("Button group count suffix", () => {
  it("formats the optional count and omits it when unset", async () => {
    const { el, host } = await render();
    const many = pick(el, ".counts .many");
    const none = pick(el, ".counts .none");
    const zero = pick(el, ".counts .zero");
    expect(many.querySelector(".count")?.textContent).toBe("(1,000)");
    expect(none.querySelector(".count")).toBeNull();
    expect(none.textContent?.trim()).toBe(host.label);
    expect(zero.querySelector(".count")?.textContent).toBe("(0)");
  });
});

describe("Button group keyboard", () => {
  it("moves focus with arrows, Home and End through the Aria toolbar", async () => {
    const { el } = await render();
    const active = pick(el, ".single .active");
    const resolved = pick(el, ".single .resolved");
    const all = pick(el, ".single .all");
    active.focus();
    expect(document.activeElement).toBe(active);
    key(active, "ArrowRight");
    expect(document.activeElement).toBe(resolved);
    key(resolved, "ArrowRight");
    expect(document.activeElement).toBe(all);
    key(all, "ArrowLeft");
    expect(document.activeElement).toBe(resolved);
    key(resolved, "Home");
    expect(document.activeElement).toBe(active);
    key(active, "End");
    expect(document.activeElement).toBe(all);
  });

  it("activates the focused item with Enter and Space", async () => {
    const { fixture, el, host } = await render();
    const active = pick(el, ".single .active");
    const resolved = pick(el, ".single .resolved");
    const enter = key(active, "Enter");
    fixture.detectChanges();
    expect(enter.defaultPrevented).toBe(true);
    expect(host.single).toBe("active");
    const space = key(resolved, " ");
    fixture.detectChanges();
    expect(space.defaultPrevented).toBe(true);
    expect(host.single).toBe("resolved");
  });
});

describe("Button group disabled states", () => {
  it("keeps a disabled item focusable, marks it aria-disabled and ignores activation", async () => {
    const { fixture, el, host } = await render();
    const on = pick(el, ".disabled-item .on");
    const off = pick(el, ".disabled-item .off");
    expect(off.getAttribute("aria-disabled")).toBe("true");
    expect(on.hasAttribute("aria-disabled")).toBe(false);
    off.focus();
    expect(document.activeElement).toBe(off);
    off.click();
    key(off, "Enter");
    fixture.detectChanges();
    expect(host.disabledItem).toBe("on");
    expect(off.getAttribute("aria-pressed")).toBe("false");
  });

  it("marks a disabled group aria-disabled and inert and ignores item activation", async () => {
    const { fixture, el, host } = await render();
    const group = pick(el, ".disabled-group");
    const a = pick(el, ".disabled-group .ga");
    const b = pick(el, ".disabled-group .gb");
    expect(group.getAttribute("aria-disabled")).toBe("true");
    expect(group.hasAttribute("inert")).toBe(true);
    b.click();
    key(b, "Enter");
    fixture.detectChanges();
    expect(host.disabledGroup).toBe("a");
    expect(a.getAttribute("aria-pressed")).toBe("true");
    expect(b.getAttribute("aria-disabled")).toBe("true");

    host.groupDisabled.set(false);
    await fixture.whenStable();
    expect(group.hasAttribute("aria-disabled")).toBe(false);
    expect(group.hasAttribute("inert")).toBe(false);
    expect(b.hasAttribute("aria-disabled")).toBe(false);
    b.click();
    fixture.detectChanges();
    expect(host.disabledGroup).toBe("b");
  });
});

describe("Button group ControlValueAccessor", () => {
  it("writes, changes and touches a single-value form control", async () => {
    const { fixture, el, host } = await render();
    const fa = pick(el, ".form .fa");
    const fb = pick(el, ".form .fb");
    const fc = pick(el, ".form .fc");
    expect(fb.getAttribute("aria-pressed")).toBe("true");
    expect(host.control.value).toBe("b");

    fa.click();
    fixture.detectChanges();
    expect(host.control.value).toBe("a");
    expect(fa.getAttribute("aria-pressed")).toBe("true");
    expect(fb.getAttribute("aria-pressed")).toBe("false");
    expect(host.control.touched).toBe(true);

    host.control.setValue("c");
    fixture.detectChanges();
    expect(fc.getAttribute("aria-pressed")).toBe("true");
    expect(host.control.value).toBe("c");
  });

  it("writes and changes a multiple-value form control", async () => {
    const { fixture, el, host } = await render();
    const mx = pick(el, ".multi-form .mx");
    const my = pick(el, ".multi-form .my");
    expect(mx.getAttribute("aria-pressed")).toBe("true");
    expect(my.getAttribute("aria-pressed")).toBe("false");
    my.click();
    fixture.detectChanges();
    expect(host.multiControl.value).toEqual(["x", "y"]);
    mx.click();
    fixture.detectChanges();
    expect(host.multiControl.value).toEqual(["y"]);
    host.multiControl.setValue(["x"]);
    fixture.detectChanges();
    expect(mx.getAttribute("aria-pressed")).toBe("true");
    expect(my.getAttribute("aria-pressed")).toBe("false");
  });

  it("disables with the form control and accepts changes again when enabled", async () => {
    const { fixture, el, host } = await render();
    const group = pick(el, ".form");
    const fa = pick(el, ".form .fa");
    host.control.disable();
    fixture.detectChanges();
    expect(group.getAttribute("aria-disabled")).toBe("true");
    expect(group.hasAttribute("inert")).toBe(true);
    expect(fa.getAttribute("aria-disabled")).toBe("true");
    fa.click();
    fixture.detectChanges();
    expect(host.control.value).toBe("b");

    host.control.enable();
    fixture.detectChanges();
    expect(group.hasAttribute("aria-disabled")).toBe(false);
    expect(group.hasAttribute("inert")).toBe(false);
    fa.click();
    fixture.detectChanges();
    expect(host.control.value).toBe("a");
  });
});
