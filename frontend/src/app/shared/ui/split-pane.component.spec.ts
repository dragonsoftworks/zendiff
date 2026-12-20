import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { SplitPaneComponent } from "./split-pane.component";

@Component({
  imports: [SplitPaneComponent],
  template: `
    <app-split-pane
      [width]="width()"
      [minWidth]="200"
      [maxWidth]="400"
      [step]="20"
      [(collapsed)]="collapsed"
      [splitterLabel]="splitterLabel"
      (widthChange)="onWidth($event)"
    >
      <div paneStart></div>
      <div paneEnd></div>
    </app-split-pane>
  `,
})
class HostComponent {
  readonly splitterLabel = "Resize pane";
  readonly width = signal(280);
  readonly collapsed = signal(false);
  readonly emitted: number[] = [];

  onWidth(value: number): void {
    this.emitted.push(value);
    this.width.set(value);
  }
}

function key(el: HTMLElement, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  el.dispatchEvent(event);
  return event;
}

function pointer(
  el: HTMLElement,
  type: string,
  init: Partial<PointerEventInit>,
): Event {
  // jsdom lacks PointerEvent; dispatch a MouseEvent carrying pointerId when missing.
  if (typeof PointerEvent === "function") {
    const event = new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      button: 0,
      ...init,
    });
    el.dispatchEvent(event);
    return event;
  }
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX: init.clientX ?? 0,
  });
  Object.defineProperty(event, "pointerId", { value: init.pointerId ?? 1 });
  el.dispatchEvent(event);
  return event;
}

describe("SplitPaneComponent", () => {
  it("resizes with keyboard arrow, Shift+arrow, Home, and End keys and updates aria-valuenow", () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const splitter = el.querySelector("[role='separator']") as HTMLElement;

    expect(splitter.getAttribute("aria-valuenow")).toBe("280");
    expect(splitter.getAttribute("aria-valuemin")).toBe("200");
    expect(splitter.getAttribute("aria-valuemax")).toBe("400");
    expect(splitter.getAttribute("aria-orientation")).toBe("vertical");

    expect(key(splitter, { key: "ArrowRight" }).defaultPrevented).toBe(true);
    fixture.detectChanges();
    expect(splitter.getAttribute("aria-valuenow")).toBe("300");

    key(splitter, { key: "ArrowLeft", shiftKey: true });
    fixture.detectChanges();
    expect(splitter.getAttribute("aria-valuenow")).toBe("220");

    key(splitter, { key: "Home" });
    fixture.detectChanges();
    expect(splitter.getAttribute("aria-valuenow")).toBe("200");

    key(splitter, { key: "ArrowLeft" });
    fixture.detectChanges();
    expect(splitter.getAttribute("aria-valuenow")).toBe("200");

    key(splitter, { key: "End" });
    fixture.detectChanges();
    expect(splitter.getAttribute("aria-valuenow")).toBe("400");

    key(splitter, { key: "ArrowRight" });
    fixture.detectChanges();
    expect(splitter.getAttribute("aria-valuenow")).toBe("400");

    expect(fixture.componentInstance.emitted).toEqual([300, 220, 200, 400]);
  });

  it("collapses on Enter and hides the start pane and splitter", () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const splitter = el.querySelector("[role='separator']") as HTMLElement;

    key(splitter, { key: "Enter" });
    fixture.detectChanges();
    expect(fixture.componentInstance.collapsed()).toBe(true);
    expect((el.querySelector(".start") as HTMLElement).hidden).toBe(true);
    expect(el.querySelector("[role='separator']")).toBeNull();
  });
});

describe("SplitPaneComponent pointer drag", () => {
  it("resizes via pointer drag and emits widthChange once on pointerup", () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const splitter = el.querySelector("[role='separator']") as HTMLElement;

    pointer(splitter, "pointerdown", { clientX: 280 });
    pointer(splitter, "pointermove", { clientX: 350 });
    fixture.detectChanges();
    expect(splitter.getAttribute("aria-valuenow")).toBe("350");
    expect(fixture.componentInstance.emitted).toEqual([]);

    pointer(splitter, "pointerup", { clientX: 350 });
    fixture.detectChanges();
    expect(fixture.componentInstance.emitted).toEqual([350]);
    expect((el.querySelector(".start") as HTMLElement).style.width).toBe(
      "350px",
    );
  });

  it("reverts width when a pointer drag is cancelled", () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const splitter = el.querySelector("[role='separator']") as HTMLElement;

    pointer(splitter, "pointerdown", { clientX: 280 });
    pointer(splitter, "pointermove", { clientX: 360 });
    fixture.detectChanges();
    expect(splitter.getAttribute("aria-valuenow")).toBe("360");

    pointer(splitter, "pointercancel", {});
    fixture.detectChanges();
    expect(splitter.getAttribute("aria-valuenow")).toBe("280");
    expect(fixture.componentInstance.emitted).toEqual([]);
  });
});
