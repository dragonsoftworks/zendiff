// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { DSW_POPOVER } from "./popover.component";
import { DSW_POPOVER_AT, DswPopoverAtDirective } from "./popover-at";
import { found } from "../../util/dom.testing";

@Component({
  imports: [DSW_POPOVER, DSW_POPOVER_AT],
  template: `
    <div class="host" tabindex="0" [dswPopoverAt]="body"></div>
    <button class="outside" type="button" [attr.aria-label]="label"></button>
    <ng-template #body dswPopover>
      <button class="field" type="button" [attr.aria-label]="label"></button>
    </ng-template>
  `,
})
class AtHost {
  readonly label = "x";
}

const rect = { x: 40, y: 60, width: 80, height: 20 };

async function render() {
  const fixture = TestBed.createComponent(AtHost);
  await fixture.whenStable();
  const at = fixture.debugElement
    .query(By.css(".host"))
    .injector.get(DswPopoverAtDirective);
  const closed = vi.fn();
  at.closed.subscribe(closed);
  const panels = (): number =>
    document.querySelectorAll("dsw-popover .panel").length;
  const openAt = async (target: Range | typeof rect): Promise<void> => {
    at.openAt(target);
    fixture.detectChanges();
    await fixture.whenStable();
  };
  return { fixture, at, closed, panels, openAt };
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(10);
});

afterEach(() => {
  vi.restoreAllMocks();
  document.querySelector(".cdk-overlay-container")?.remove();
});

describe("DswPopoverAt", () => {
  it("opens one panel at a rect and moves it on a second call without closing", async () => {
    const { panels, openAt, closed } = await render();
    expect(panels()).toBe(0);
    await openAt(rect);
    expect(panels()).toBe(1);
    await openAt({ ...rect, y: 200 });
    expect(panels()).toBe(1);
    expect(closed).not.toHaveBeenCalled();
  });

  it("takes a Range through its bounding rect", async () => {
    const { panels, openAt } = await render();
    const range = document.createRange();
    const bounds = vi.fn(() => new DOMRect(1, 2, 3, 4));
    range.getBoundingClientRect = bounds;
    await openAt(range);
    expect(bounds).toHaveBeenCalledTimes(1);
    expect(panels()).toBe(1);
  });

  it("closes on Escape, emits closed once and focuses the host", async () => {
    const { fixture, panels, openAt, closed } = await render();
    await openAt(rect);
    const field = found(document, "dsw-popover .field", HTMLElement);
    field.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await fixture.whenStable();
    expect(panels()).toBe(0);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(
      fixture.debugElement.query(By.css(".host")).nativeElement,
    );
  });

  it("stays open on a pointer-down in the host and closes on one outside", async () => {
    const { fixture, panels, openAt } = await render();
    await openAt(rect);
    const down = (selector: string): void => {
      fixture.debugElement
        .query(By.css(selector))
        .nativeElement.dispatchEvent(
          new MouseEvent("pointerdown", { bubbles: true, cancelable: true }),
        );
    };
    down(".host");
    expect(panels()).toBe(1);
    down(".outside");
    await fixture.whenStable();
    expect(panels()).toBe(0);
  });
});
