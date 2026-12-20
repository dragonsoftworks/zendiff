import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  signal,
} from "@angular/core";

let nextPaneId = 0;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Two-pane horizontal split with a resizable, collapsible start pane.
 * Uses pointer events (never mousedown) and a keyboard-accessible vertical separator.
 */
@Component({
  selector: "app-split-pane",
  template: `
    <div
      class="start"
      [id]="startId"
      [hidden]="collapsed()"
      [style.width.px]="currentWidth()"
    >
      <ng-content select="[paneStart]" />
    </div>
    @if (!collapsed()) {
      <div
        class="splitter"
        [class.dragging]="dragWidth() !== undefined"
        role="separator"
        tabindex="0"
        [attr.aria-orientation]="'vertical'"
        [attr.aria-label]="splitterLabel()"
        [attr.aria-controls]="startId"
        [attr.aria-valuemin]="minWidth()"
        [attr.aria-valuemax]="maxWidth()"
        [attr.aria-valuenow]="currentWidth()"
        (pointerdown)="onPointerDown($event)"
        (pointermove)="onPointerMove($event)"
        (pointerup)="onPointerUp($event)"
        (pointercancel)="onPointerCancel()"
        (keydown)="onKeyDown($event)"
      ></div>
    }
    <div class="end">
      <ng-content select="[paneEnd]" />
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      min-width: 0;
      min-height: 0;
    }
    .start {
      display: flex;
      flex: none;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }
    .splitter {
      position: relative;
      flex: none;
      width: 5px;
      margin-left: -2px;
      margin-right: -2px;
      z-index: 1;
      cursor: col-resize;
      touch-action: none;
      background: transparent;

      &::before {
        content: "";
        position: absolute;
        top: 0;
        bottom: 0;
        left: 2px;
        width: 1px;
        background: var(--mat-sys-outline-variant);
      }

      &:hover::before,
      &.dragging::before {
        width: 2px;
        left: 1px;
        background: var(--mat-sys-primary);
      }

      &:focus-visible {
        outline: 2px solid var(--app-focus);
        outline-offset: -1px;
      }
    }
    .end {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SplitPaneComponent {
  /** Persisted width of the start pane in px; emits `widthChange` when resized. */
  readonly width = model(280);
  readonly minWidth = input(180);
  readonly maxWidth = input(600);
  readonly step = input(16);
  readonly collapsed = model(false);
  readonly splitterLabel = input.required<string>();

  protected readonly startId = `split-pane-start-${nextPaneId++}`;
  protected readonly dragWidth = signal<number | undefined>(undefined);
  protected readonly currentWidth = computed(() =>
    clamp(this.dragWidth() ?? this.width(), this.minWidth(), this.maxWidth()),
  );

  private dragPointerId: number | undefined;
  private dragStartX = 0;
  private dragStartWidth = 0;

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || this.dragPointerId !== undefined) {
      return;
    }
    event.preventDefault();
    const el = event.currentTarget as HTMLElement;
    if (typeof el.setPointerCapture === "function") {
      el.setPointerCapture(event.pointerId);
    }
    this.dragPointerId = event.pointerId;
    this.dragStartX = event.clientX;
    this.dragStartWidth = this.currentWidth();
    this.dragWidth.set(this.dragStartWidth);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (event.pointerId !== this.dragPointerId) {
      return;
    }
    const next = clamp(
      this.dragStartWidth + (event.clientX - this.dragStartX),
      this.minWidth(),
      this.maxWidth(),
    );
    this.dragWidth.set(next);
  }

  protected onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.dragPointerId) {
      return;
    }
    const el = event.currentTarget as HTMLElement;
    if (
      typeof el.hasPointerCapture === "function" &&
      el.hasPointerCapture(event.pointerId)
    ) {
      el.releasePointerCapture(event.pointerId);
    }
    const next = this.dragWidth();
    this.dragPointerId = undefined;
    this.dragWidth.set(undefined);
    if (next !== undefined) {
      this.width.set(next);
    }
  }

  protected onPointerCancel(): void {
    this.dragPointerId = undefined;
    this.dragWidth.set(undefined);
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const step = event.shiftKey ? this.step() * 4 : this.step();
    const current = this.currentWidth();
    let next: number | undefined;
    switch (event.key) {
      case "ArrowRight":
        next = current + step;
        break;
      case "ArrowLeft":
        next = current - step;
        break;
      case "Home":
        next = this.minWidth();
        break;
      case "End":
        next = this.maxWidth();
        break;
      case "Enter":
        event.preventDefault();
        this.collapsed.set(true);
        return;
      default:
        return;
    }
    event.preventDefault();
    this.width.set(clamp(next, this.minWidth(), this.maxWidth()));
  }
}
