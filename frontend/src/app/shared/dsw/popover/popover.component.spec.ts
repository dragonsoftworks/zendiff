// Copied from dsw-guidelines presets/angular @ v1.0.0-851-gc7c22e1; do not edit, rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MatButtonModule } from "@angular/material/button";
import { MatFormField, MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { By } from "@angular/platform-browser";
import { ButtonDirective } from "../button/button";
import {
  DSW_POPOVER,
  DSW_POPOVER_POSITIONS,
  DswPopoverTriggerDirective,
} from "./popover.component";

@Component({
  imports: [DSW_POPOVER, ButtonDirective, MatButtonModule],
  template: `
    <button class="trigger" type="button" [dswPopoverTrigger]="panel">
      {{ label }}
    </button>
    <button class="outside" type="button">{{ label }}</button>
    <ng-template #panel dswPopover>
      <button class="field" mat-button type="button">{{ label }}</button>
      <div dswPopoverActions>
        <button dswButton="quiet" size="sm" type="button">
          {{ label }}
        </button>
      </div>
    </ng-template>
  `,
})
class Host {
  readonly label = "x";
}

@Component({
  imports: [DSW_POPOVER, MatFormFieldModule, MatInputModule],
  template: `
    <ng-template #fields>
      <mat-form-field class="field">
        <mat-label i18n="@@dsw.popover.spec.field">Link</mat-label>
        <input matInput />
        <mat-hint i18n="@@dsw.popover.spec.hint">Hint</mat-hint>
      </mat-form-field>
    </ng-template>
    <dsw-popover [content]="fields" />
  `,
})
class FieldHost {}

async function render() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el: unknown = fixture.nativeElement;
  if (!(el instanceof HTMLElement)) throw new Error("no host element");
  const trigger = el.querySelector(".trigger");
  const outside = el.querySelector(".outside");
  if (!(trigger instanceof HTMLButtonElement)) throw new Error("no trigger");
  if (!(outside instanceof HTMLButtonElement)) throw new Error("no outside");
  const triggerDirective = fixture.debugElement
    .query(By.css(".trigger"))
    .injector.get(DswPopoverTriggerDirective);
  const closed = vi.fn();
  triggerDirective.closed.subscribe(closed);
  const panel = (): HTMLElement | null =>
    document.querySelector("dsw-popover .panel");
  const open = async (): Promise<void> => {
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    TestBed.tick();
    fixture.detectChanges();
  };
  const closeButton = (): HTMLButtonElement => {
    const button = document.querySelector("dsw-popover .close");
    if (!(button instanceof HTMLButtonElement)) throw new Error("no close");
    return button;
  };
  return { fixture, trigger, outside, closed, panel, open, closeButton };
}

beforeEach(() => {
  // jsdom has no layout: the CDK focus trap only sees elements with geometry.
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(10);
});

afterEach(() => {
  vi.restoreAllMocks();
  document.querySelector(".cdk-overlay-container")?.remove();
});

describe("DswPopover panel", () => {
  it("opens below the origin, with no backdrop, below/above positions and a Close button", async () => {
    const { trigger, panel, open, closeButton } = await render();
    expect(DSW_POPOVER_POSITIONS[0]).toEqual({
      originX: "start",
      originY: "bottom",
      overlayX: "start",
      overlayY: "top",
    });
    expect(DSW_POPOVER_POSITIONS[1]).toEqual({
      originX: "start",
      originY: "top",
      overlayX: "start",
      overlayY: "bottom",
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await open();
    expect(panel()).not.toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector(".cdk-overlay-backdrop")).toBeNull();
    expect(closeButton().getAttribute("aria-label")).toBe("Close");
    expect(closeButton().classList.contains("dsw-button-quiet")).toBe(true);
    expect(closeButton().classList.contains("dsw-button-icon")).toBe(true);
    expect(closeButton().querySelector("svg[appIcon]")).not.toBeNull();
  });

  it("closes from the Close button, emits closed and returns focus to the origin", async () => {
    const { fixture, trigger, panel, open, closeButton, closed } =
      await render();
    await open();
    expect(document.activeElement).toBe(
      document.querySelector("dsw-popover .field"),
    );
    closeButton().click();
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(trigger);
  });
});

describe("DswPopover dismissal", () => {
  it("closes on Escape, emits closed and returns focus to the origin", async () => {
    const { fixture, trigger, panel, open, closed } = await render();
    await open();
    const field = document.querySelector("dsw-popover .field");
    if (!(field instanceof HTMLElement)) throw new Error("no field");
    field.focus();
    field.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(trigger);
  });

  it("closes on outside pointer-down, ignores the origin and returns focus to it", async () => {
    const { fixture, trigger, outside, panel, open, closed } = await render();
    await open();
    trigger.dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, cancelable: true }),
    );
    expect(panel()).not.toBeNull();
    outside.dispatchEvent(
      new MouseEvent("pointerdown", { bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(trigger);
  });
});

describe("DswPopover content and defaults", () => {
  it("closes on outside click and toggles closed when the origin is clicked", async () => {
    const { fixture, trigger, outside, panel, open, closed } = await render();
    await open();
    outside.click();
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
    await open();
    trigger.click();
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(trigger);
  });

  it("puts the action row in the kit's end-aligned action class with kit buttons", async () => {
    const { open } = await render();
    await open();
    const actions = document.querySelector("dsw-popover .dsw-popover-actions");
    expect(actions).not.toBeNull();
    expect(actions?.querySelector("button.dsw-button-quiet")).not.toBeNull();
  });

  it("defaults fields to outline with dynamic subscript sizing", async () => {
    const fixture = TestBed.createComponent(FieldHost);
    await fixture.whenStable();
    const field = fixture.debugElement
      .query(By.directive(MatFormField))
      .injector.get(MatFormField);
    expect(field.appearance).toBe("outline");
    expect(field.subscriptSizing).toBe("dynamic");
  });
});
