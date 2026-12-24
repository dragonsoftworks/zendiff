// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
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
  DswPopoverComponent,
  DswPopoverTriggerDirective,
} from "./popover.component";
import { found, host } from "../../util/dom.testing";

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
  const el = host(fixture);
  const trigger = found(el, ".trigger", HTMLButtonElement);
  const outside = found(el, ".outside", HTMLButtonElement);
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
    const button = found(document, "dsw-popover .close", HTMLButtonElement);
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

  it("is a dialog named by the trigger, or by its label input", async () => {
    const { trigger, panel, open } = await render();
    await open();
    expect(panel()?.getAttribute("role")).toBe("dialog");
    const labelledBy = panel()?.getAttribute("aria-labelledby");
    expect(labelledBy).toBe(trigger.id);
    expect(trigger.id).not.toBe("");
    const labelled = TestBed.createComponent(DswPopoverComponent);
    labelled.componentRef.setInput("label", "Edit link");
    labelled.detectChanges();
    const named = labelled.nativeElement.querySelector(".panel");
    expect(named.getAttribute("aria-label")).toBe("Edit link");
    expect(named.hasAttribute("aria-labelledby")).toBe(false);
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
    const field = found(document, "dsw-popover .field", HTMLElement);
    field.focus();
    field.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await fixture.whenStable();
    expect(panel()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps the popover open when a field already handled Escape", async () => {
    const { fixture, panel, open, closed } = await render();
    await open();
    const field = found(document, "dsw-popover .field", HTMLElement);
    field.addEventListener("keydown", (e) => {
      e.preventDefault();
    });
    field.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );
    await fixture.whenStable();
    expect(panel()).not.toBeNull();
    expect(closed).not.toHaveBeenCalled();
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
