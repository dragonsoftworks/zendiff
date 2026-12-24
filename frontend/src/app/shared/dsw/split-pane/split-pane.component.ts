// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Directionality } from "@angular/cdk/bidi";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  InjectionToken,
  computed,
  inject,
  input,
  type OnInit,
  model,
  signal,
} from "@angular/core";

/** `horizontal`: the panes sit side by side (a vertical divider). `vertical`: one above the other (a horizontal divider). */
export enum DswSplitPaneOrientation {
  Horizontal = "horizontal",
  Vertical = "vertical",
}

/**
 * Where a split pane keeps its size between sessions. The app provides one (local storage, a settings file); the kit
 * never touches storage itself. Without a provider the size lives only as long as the component.
 */
export interface DswSplitPaneStore {
  /** The saved size in px for `key`, or `undefined` when none is saved. */
  read(key: string): number | undefined;
  write(key: string, size: number): void;
}

export const DSW_SPLIT_PANE_STORE = new InjectionToken<DswSplitPaneStore>(
  "DSW_SPLIT_PANE_STORE",
);

let nextPaneId = 0;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Two panes with a draggable divider, the start pane sized in px and the end pane taking the rest.
 *
 *     <dsw-split-pane ariaLabel="Resize files" storeKey="files-width" [defaultSize]="280" [minStart]="180">
 *       <div dswPaneStart>…</div>
 *       <div dswPaneEnd>…</div>
 *     </dsw-split-pane>
 *
 * The divider is a `role="separator"` with `aria-valuenow|min|max` (px of the start pane) and a roving focus stop:
 * arrows move it by `step` (Shift: four steps; Left/Right when side by side, Up/Down when stacked), the way the arrow
 * points in either reading direction, as a drag does. Home and End jump
 * to the smallest and largest start pane, a double click restores `defaultSize`. A drag uses pointer events with
 * pointer capture (CDK drag moves elements by transform, which does not resize flex panes). `minStart` and `minEnd`
 * bound both panes; the end pane's bound uses the measured host size (ResizeObserver). `size` is a model; with a
 * `storeKey` and a provided `DSW_SPLIT_PANE_STORE` the size is read on start and written on every committed change.
 * The app may set the divider's line (`--dsw-split-pane-line`) and grab area (`--dsw-split-pane-hit`, on touch at least
 * `--dsw-target`).
 * Import `DSW_SPLIT_PANE`.
 */
@Component({
  selector: "dsw-split-pane",
  template: `
    <div class="start" [id]="startId" [style.flex-basis.px]="current()">
      <ng-content select="[dswPaneStart]" />
    </div>
    <div
      class="divider"
      [class.dragging]="dragSize() !== undefined"
      role="separator"
      tabindex="0"
      [attr.aria-orientation]="ariaOrientation()"
      [attr.aria-label]="ariaLabel()"
      [attr.aria-controls]="startId"
      [attr.aria-valuemin]="minStart()"
      [attr.aria-valuemax]="ariaMax()"
      [attr.aria-valuenow]="current()"
      (pointerdown)="onPointerDown($event)"
      (pointermove)="onPointerMove($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="onPointerCancel()"
      (keydown)="onKeyDown($event)"
      (dblclick)="reset()"
    ></div>
    <div class="end">
      <ng-content select="[dswPaneEnd]" />
    </div>
  `,
  styleUrl: "./split-pane.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-split-pane",
    "[class.dsw-split-pane-vertical]": "isVertical()",
  },
})
export class DswSplitPaneComponent implements OnInit {
  /** Size of the start pane in px. Two-way; clamped to the bounds when shown. */
  readonly size = model<number>();
  /** The size used when nothing is saved and after a double click. */
  readonly defaultSize = input(280);
  /** Smallest start pane in px. */
  readonly minStart = input(120);
  /** Smallest end pane in px. */
  readonly minEnd = input(120);
  /** Keyboard step in px. */
  readonly step = input(16);
  readonly orientation = input<`${DswSplitPaneOrientation}`>(
    DswSplitPaneOrientation.Horizontal,
  );
  /** Names the divider; the app supplies translated text. */
  readonly ariaLabel = input.required<string>();
  /** Key for the store; without it, or without a provided store, the size is not persisted. */
  readonly storeKey = input<string>();

  protected readonly startId = `dsw-split-pane-start-${nextPaneId++}`;
  protected readonly dragSize = signal<number | undefined>(undefined);
  protected readonly isVertical = computed(
    () => this.orientation() === "vertical",
  );
  protected readonly ariaOrientation = computed(() =>
    this.isVertical() ? "horizontal" : "vertical",
  );
  private readonly extent = signal(0);
  protected readonly max = computed(() => {
    const total = this.extent();
    return total > 0
      ? Math.max(this.minStart(), total - this.minEnd() - this.dividerPx)
      : Infinity;
  });
  protected readonly ariaMax = computed(() =>
    Number.isFinite(this.max()) ? this.max() : null,
  );
  protected readonly current = computed(() =>
    clamp(
      this.dragSize() ?? this.size() ?? this.defaultSize(),
      this.minStart(),
      this.max(),
    ),
  );

  private readonly store = inject(DSW_SPLIT_PANE_STORE, { optional: true });
  private readonly direction = inject(Directionality).valueSignal;
  /** Side by side in a right-to-left text: the start pane is on the right, so it grows to the left. */
  private readonly mirrored = computed(
    () => !this.isVertical() && this.direction() === "rtl",
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private dragPointerId: number | undefined;
  private dragOrigin = 0;
  private dragStartSize = 0;
  /** Layout space of the divider in px, read from the rendered divider. */
  private dividerPx = 0;

  constructor() {
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(this.host.nativeElement);
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
  }

  ngOnInit(): void {
    const key = this.storeKey();
    if (key === undefined || this.size() !== undefined) return;
    this.size.set(this.store?.read(key));
  }

  private measure(): void {
    const el = this.host.nativeElement;
    const rect = el.getBoundingClientRect();
    const line = el
      .querySelector<HTMLElement>(".divider")
      ?.getBoundingClientRect();
    const vertical = this.isVertical();
    this.dividerPx =
      line === undefined ? 0 : vertical ? line.height : line.width;
    this.extent.set(vertical ? rect.height : rect.width);
  }

  private commit(next: number): void {
    const value = clamp(next, this.minStart(), this.max());
    this.size.set(value);
    const key = this.storeKey();
    if (key !== undefined) this.store?.write(key, value);
  }

  protected reset(): void {
    this.commit(this.defaultSize());
  }

  private coordinate(event: PointerEvent): number {
    return this.isVertical() ? event.clientY : event.clientX;
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || this.dragPointerId !== undefined) return;
    event.preventDefault();
    const el = event.currentTarget;
    if (!(el instanceof HTMLElement)) return;
    if (typeof el.setPointerCapture === "function") {
      el.setPointerCapture(event.pointerId);
    }
    this.measure();
    this.dragPointerId = event.pointerId;
    this.dragOrigin = this.coordinate(event);
    this.dragStartSize = this.current();
    this.dragSize.set(this.dragStartSize);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (event.pointerId !== this.dragPointerId) return;
    const distance = this.coordinate(event) - this.dragOrigin;
    const moved = this.mirrored() ? -distance : distance;
    this.dragSize.set(
      clamp(this.dragStartSize + moved, this.minStart(), this.max()),
    );
  }

  protected onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.dragPointerId) return;
    const el = event.currentTarget;
    if (
      el instanceof HTMLElement &&
      typeof el.hasPointerCapture === "function" &&
      el.hasPointerCapture(event.pointerId)
    ) {
      el.releasePointerCapture(event.pointerId);
    }
    const next = this.dragSize();
    this.dragPointerId = undefined;
    this.dragSize.set(undefined);
    if (next !== undefined) this.commit(next);
  }

  protected onPointerCancel(): void {
    this.dragPointerId = undefined;
    this.dragSize.set(undefined);
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const step = event.shiftKey ? this.step() * 4 : this.step();
    const [less, more] = this.isVertical()
      ? ["ArrowUp", "ArrowDown"]
      : this.mirrored()
        ? ["ArrowRight", "ArrowLeft"]
        : ["ArrowLeft", "ArrowRight"];
    let next: number;
    switch (event.key) {
      case more:
        next = this.current() + step;
        break;
      case less:
        next = this.current() - step;
        break;
      case "Home":
        next = this.minStart();
        break;
      case "End":
        next = this.max() === Infinity ? this.current() : this.max();
        break;
      default:
        return;
    }
    event.preventDefault();
    this.commit(next);
  }
}

export const DSW_SPLIT_PANE = [DswSplitPaneComponent] as const;
