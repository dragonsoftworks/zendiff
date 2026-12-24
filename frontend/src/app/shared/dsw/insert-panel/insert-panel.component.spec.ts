// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-258-g327d808f; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { DswInsertItem } from "./insert-panel.component";
import { DSW_INSERT_PANEL } from "./insert-panel.component";
import { host } from "../../util/dom.testing";

const ITEMS: readonly DswInsertItem[] = [
  { code: "repo:", insert: "repo:", text: "A repository", example: "repo:api" },
  {
    code: "author:",
    insert: "author:",
    text: "An author",
    example: "author:me",
  },
  { code: "is:open", insert: "is:open", text: "Open only", example: "is:open" },
];

@Component({
  imports: [DSW_INSERT_PANEL],
  template: `
    <input #f dswInput class="field" />
    <textarea #t matInput class="area"></textarea>
    <button type="button" class="away" i18n="@@dsw.insert-panel.spec.away">
      Away
    </button>
    <dsw-insert-panel
      [(open)]="open"
      [field]="target() === 'input' ? f : t"
      heading="Filters"
      i18n-heading="@@dsw.insert-panel.spec.heading"
      [items]="items()"
      [fieldArrowDown]="arrowDown()"
      [spaceBefore]="spaceBefore()"
      (inserted)="inserted.push($event.code)"
    />
  `,
})
class Host {
  readonly open = signal(false);
  readonly target = signal<"input" | "area">("input");
  readonly items = signal(ITEMS);
  readonly arrowDown = signal(true);
  readonly spaceBefore = signal(false);
  readonly inserted: string[] = [];
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const root = host(fixture);
  const field = root.querySelector<HTMLInputElement>(".field");
  const area = root.querySelector<HTMLTextAreaElement>(".area");
  const away = root.querySelector<HTMLButtonElement>(".away");
  if (!field || !area || !away) throw new Error("no field");
  const panel = (): HTMLElement | null => document.querySelector(".panel");
  const chips = (): HTMLButtonElement[] =>
    Array.from(document.querySelectorAll<HTMLButtonElement>(".panel button"));
  const chip = (index: number): HTMLButtonElement => {
    const found = chips()[index];
    if (!found) throw new Error(`no chip ${index}`);
    return found;
  };
  const open = (): void => {
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    TestBed.tick();
  };
  const key = (el: Element, k: string): void => {
    el.dispatchEvent(
      new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    TestBed.tick();
  };
  return { fixture, field, area, away, panel, chips, chip, open, key };
}

afterEach(() => {
  document.querySelectorAll(".cdk-overlay-container").forEach((e) => {
    e.remove();
  });
});

it("is absent while closed and lists a chip, text and example per item when open", () => {
  const t = setup();
  expect(t.panel()).toBeNull();
  t.open();
  expect(t.panel()?.getAttribute("aria-label")).toBe("Filters");
  expect(t.chips().map((c) => c.textContent.trim())).toEqual([
    "repo:",
    "author:",
    "is:open",
  ]);
  expect(t.chips()[0]?.classList.contains("dsw-tag")).toBe(true);
  expect(t.panel()?.querySelectorAll(".text")[1]?.textContent).toBe(
    "An author",
  );
  expect(t.panel()?.querySelectorAll(".example")[0]?.textContent).toBe(
    "repo:api",
  );
});

it("renders no rows for an empty list", () => {
  const t = setup();
  t.fixture.componentInstance.items.set([]);
  t.open();
  expect(t.chips()).toHaveLength(0);
});

it("inserts at the caret, fires input, refocuses the field and emits inserted", () => {
  const t = setup();
  t.field.value = "ab cd";
  t.field.setSelectionRange(2, 2);
  const seen = vi.fn();
  t.field.addEventListener("input", seen);
  t.open();
  t.chips()[0]?.click();
  expect(t.field.value).toBe("abrepo: cd");
  expect(t.field.selectionStart).toBe(7);
  expect(seen).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(t.field);
  expect(t.fixture.componentInstance.inserted).toEqual(["repo:"]);
});

it("replaces the selection and works on a textarea", () => {
  const t = setup();
  t.fixture.componentInstance.target.set("area");
  t.area.value = "xx yy";
  t.area.setSelectionRange(0, 2);
  t.fixture.detectChanges();
  t.open();
  t.chips()[1]?.click();
  expect(t.area.value).toBe("author: yy");
});

it("moves focus with ArrowDown from the field and between chips, ArrowUp on the first returns to the field", () => {
  const t = setup();
  t.field.focus();
  t.open();
  t.key(t.field, "ArrowDown");
  expect(document.activeElement).toBe(t.chips()[0]);
  t.key(t.chip(0), "ArrowDown");
  expect(document.activeElement).toBe(t.chips()[1]);
  t.key(t.chip(2), "ArrowDown");
  expect(document.activeElement).toBe(t.chips()[2]);
  t.key(t.chip(2), "ArrowUp");
  expect(document.activeElement).toBe(t.chips()[1]);
  t.key(t.chip(0), "ArrowUp");
  expect(document.activeElement).toBe(t.field);
  expect(t.panel()).not.toBeNull();
});

it("closes on Escape from the field without moving focus", () => {
  const t = setup();
  t.field.focus();
  t.open();
  t.key(t.field, "Escape");
  expect(t.fixture.componentInstance.open()).toBe(false);
  expect(t.panel()).toBeNull();
  expect(document.activeElement).toBe(t.field);
});

it("closes on Escape inside the panel and returns focus to the field", () => {
  const t = setup();
  t.open();
  t.chips()[0]?.focus();
  t.key(t.chip(0), "Escape");
  expect(t.panel()).toBeNull();
  expect(document.activeElement).toBe(t.field);
});

it("closes on a pointer-down outside, stays open for one on the field or panel", () => {
  const t = setup();
  t.open();
  t.field.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  t.chips()[0]?.dispatchEvent(
    new PointerEvent("pointerdown", { bubbles: true }),
  );
  t.fixture.detectChanges();
  expect(t.panel()).not.toBeNull();
  document.body.dispatchEvent(
    new PointerEvent("pointerdown", { bubbles: true }),
  );
  t.fixture.detectChanges();
  expect(t.fixture.componentInstance.open()).toBe(false);
  expect(t.panel()).toBeNull();
});

it("reopens after closing and removes its overlay when destroyed", () => {
  const t = setup();
  t.open();
  t.fixture.componentInstance.open.set(false);
  t.fixture.detectChanges();
  TestBed.tick();
  expect(t.panel()).toBeNull();
  t.open();
  expect(t.panel()).not.toBeNull();
  t.fixture.destroy();
  expect(t.panel()).toBeNull();
});

it("closes when focus leaves the field and the panel, without taking focus back", () => {
  const t = setup();
  t.field.focus();
  t.open();
  t.away.focus();
  t.fixture.detectChanges();
  expect(t.fixture.componentInstance.open()).toBe(false);
  expect(document.activeElement).toBe(t.away);
  t.field.focus();
  t.open();
  t.chip(0).focus();
  t.away.focus();
  expect(t.fixture.componentInstance.open()).toBe(false);
  expect(document.activeElement).toBe(t.away);
});

it("closes when the field is blurred to nowhere", () => {
  const t = setup();
  t.field.focus();
  t.open();
  t.field.blur();
  expect(t.fixture.componentInstance.open()).toBe(false);
});

it("stays open while focus moves between field and chips, and when the window blurs", () => {
  const t = setup();
  t.field.focus();
  t.open();
  t.chip(0).focus();
  t.chip(1).focus();
  t.field.focus();
  t.field.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  expect(t.fixture.componentInstance.open()).toBe(true);
});

it("stays open when a press on a chip blurs the field to nowhere, so the click inserts", () => {
  const t = setup();
  t.field.focus();
  t.open();
  t.chip(0).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  t.field.blur();
  expect(t.fixture.componentInstance.open()).toBe(true);
  t.chip(0).click();
  expect(t.field.value).toBe("repo:");
  t.key(t.field, "Tab");
  t.field.blur();
  expect(t.fixture.componentInstance.open()).toBe(false);
});

it("leaves ArrowDown in the field alone when fieldArrowDown is off", () => {
  const t = setup();
  t.fixture.componentInstance.arrowDown.set(false);
  t.field.focus();
  t.open();
  const event = new KeyboardEvent("keydown", {
    key: "ArrowDown",
    bubbles: true,
    cancelable: true,
  });
  t.field.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
  expect(document.activeElement).toBe(t.field);
});

it.each([
  ["ab", 2, "ab repo:"],
  ["ab cd", 3, "ab repo:cd"],
  ["ab", 0, "repo:ab"],
  ["a\n", 2, "a\nrepo:"],
])("with spaceBefore inserts into %j at %i", (value, caret, result) => {
  const t = setup();
  t.fixture.componentInstance.spaceBefore.set(true);
  t.fixture.componentInstance.target.set("area");
  t.area.value = value;
  t.area.setSelectionRange(caret, caret);
  t.fixture.detectChanges();
  t.open();
  t.chip(0).click();
  expect(t.area.value).toBe(result);
});
