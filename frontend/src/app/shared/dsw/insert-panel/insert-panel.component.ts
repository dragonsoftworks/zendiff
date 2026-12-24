// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-258-g327d808f; rerun bin/preset.
import type { ConnectedPosition, OverlayRef } from "@angular/cdk/overlay";
import { Overlay, OverlayConfig } from "@angular/cdk/overlay";
import { TemplatePortal } from "@angular/cdk/portal";
import type { TemplateRef } from "@angular/core";
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  output,
  viewChild,
  ViewContainerRef,
} from "@angular/core";
import { DswTagButtonComponent } from "../tag/tag.component";

/** One row of an insert panel: a chip that inserts `insert`, and the text that explains it. */
export interface DswInsertItem {
  /** Chip label, shown as a `dsw-tag`. */
  readonly code: string;
  /** Text inserted at the caret when the chip is chosen. */
  readonly insert: string;
  /** One short line saying what the chip does. */
  readonly text: string;
  /** A sample of the chip in use, shown muted under the text. */
  readonly example: string;
}

/** The fields the panel can insert into: they have a caret and a value. */
export type DswInsertField = HTMLInputElement | HTMLTextAreaElement;

const POSITIONS: readonly ConnectedPosition[] = [
  { originX: "start", originY: "bottom", overlayX: "start", overlayY: "top" },
  { originX: "start", originY: "top", overlayX: "start", overlayY: "bottom" },
];

let nextId = 0;

/**
 * An overlay hung under a text field that lists the tokens its syntax accepts (`dsw-insert-panel`). The field keeps
 * focus: ArrowDown in the field moves focus to the first chip (`fieldArrowDown`), ArrowUp/ArrowDown move between chips
 * (ArrowUp on the first returns to the field), Enter or click inserts the chip at the caret and refocuses the field,
 * Escape closes. A pointer-down outside the panel and the field closes it, and so does focus leaving both, which stays
 * where it went. An app with its own list on ArrowDown sets `[fieldArrowDown]="false"` and calls `focusFirst()` from
 * Tab. `spaceBefore` keeps the inserted text apart from a word before the caret. The insert replaces the selection through the field's
 * public `setRangeText` and fires an `input` event, so Angular forms see the new value. `open` is two-way.
 *
 *     <input #f [formControl]="query" />
 *     <dsw-insert-panel [(open)]="show" [field]="f" heading="Filters" [items]="items" />
 *
 * Unlike `dsw-hint-panel` (a dismissible inline note in the page flow), this is a floating overlay tied to a field
 * that acts on the field's value.
 */
@Component({
  selector: "dsw-insert-panel",
  imports: [DswTagButtonComponent],
  template: `
    <ng-template #panelTemplate>
      <div
        class="panel"
        role="dialog"
        [id]="id"
        [attr.aria-label]="heading()"
        (keydown)="onPanelKey($event)"
      >
        <p class="heading">{{ heading() }}</p>
        <ul class="rows">
          @for (item of items(); track item.code) {
            <li class="row">
              <button dswTag type="button" (click)="insert(item)">
                {{ item.code }}
              </button>
              <span class="text">{{ item.text }}</span>
              <span class="example">{{ item.example }}</span>
            </li>
          }
        </ul>
      </div>
    </ng-template>
  `,
  styleUrl: "./insert-panel.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "dsw-insert-panel" },
})
export class DswInsertPanelComponent {
  private readonly overlay = inject(Overlay);
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly template =
    viewChild.required<TemplateRef<unknown>>("panelTemplate");
  private ref: OverlayRef | null = null;
  private cleanup: (() => void) | null = null;

  readonly id = `dsw-insert-panel-${nextId++}`;
  /** Whether the panel is shown (two-way). */
  readonly open = model(false);
  /** The text input or textarea the panel hangs under and inserts into. */
  readonly field = input.required<DswInsertField>();
  readonly heading = input.required<string>();
  readonly items = input.required<readonly DswInsertItem[]>();
  /** Whether ArrowDown in the field moves focus to the first chip; when false the key is left alone. */
  readonly fieldArrowDown = input(true, { transform: booleanAttribute });
  /** Adds one space before the inserted text when the character before the caret is not whitespace. */
  readonly spaceBefore = input(false, { transform: booleanAttribute });
  /** Fires after a chip was inserted. */
  readonly inserted = output<DswInsertItem>();

  constructor() {
    effect(() => {
      if (this.open()) this.show(this.field());
      else this.hide();
    });
    inject(DestroyRef).onDestroy(() => {
      this.hide();
    });
  }

  /** Inserts `item.insert` at the caret (replacing the selection), refocuses the field and emits `inserted`. */
  insert(item: DswInsertItem): void {
    const field = this.field();
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const before = field.value.slice(0, start);
    const space = this.spaceBefore() && /\S$/.test(before) ? " " : "";
    field.setRangeText(space + item.insert, start, end, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.focus();
    this.inserted.emit(item);
  }

  /** Moves focus onto the first chip. */
  focusFirst(): void {
    this.chips()[0]?.focus();
  }

  protected onPanelKey(event: KeyboardEvent): void {
    const chips = this.chips();
    const target = event.target;
    const at = target instanceof HTMLElement ? chips.indexOf(target) : -1;
    if (event.key === "Escape") {
      this.close(true);
    } else if (event.key === "ArrowDown" && at >= 0) {
      chips[Math.min(at + 1, chips.length - 1)]?.focus();
    } else if (event.key === "ArrowUp" && at >= 0) {
      if (at === 0) this.field().focus();
      else chips[at - 1]?.focus();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  private close(refocus: boolean): void {
    this.open.set(false);
    if (refocus) this.field().focus();
  }

  private show(field: DswInsertField): void {
    if (this.ref) return;
    const ref = this.overlay.create(
      new OverlayConfig({
        hasBackdrop: false,
        positionStrategy: this.overlay
          .position()
          .flexibleConnectedTo(field)
          .withPositions([...POSITIONS])
          .withFlexibleDimensions(true)
          .withPush(true),
        scrollStrategy: this.overlay.scrollStrategies.reposition(),
      }),
    );
    ref.attach(new TemplatePortal(this.template(), this.viewContainer));
    this.ref = ref;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        this.close(false);
      } else if (event.key === "ArrowDown" && this.fieldArrowDown()) {
        event.preventDefault();
        this.focusFirst();
      }
    };
    const panel = ref.overlayElement;
    const inside = (target: EventTarget | null): boolean =>
      target instanceof Node &&
      (field.contains(target) || panel.contains(target));
    // A press in the panel may blur the field to nowhere (not every browser focuses a clicked button): not a leave.
    let pressed = false;
    const onDown = (event: PointerEvent): void => {
      pressed = event.target instanceof Node && panel.contains(event.target);
      if (!inside(event.target)) this.close(false);
    };
    const onAnyKey = (): void => {
      pressed = false;
    };
    const onFocusOut = (event: FocusEvent): void => {
      const next = event.relatedTarget;
      // A window that loses focus reports no new target and keeps the element active.
      const stays =
        next === null &&
        (pressed || field.ownerDocument.activeElement === event.target);
      if (!stays && !inside(next)) this.close(false);
    };
    const host: HTMLElement = field;
    host.addEventListener("keydown", onKey);
    host.addEventListener("focusout", onFocusOut);
    panel.addEventListener("focusout", onFocusOut);
    field.ownerDocument.addEventListener("pointerdown", onDown, true);
    field.ownerDocument.addEventListener("keydown", onAnyKey, true);
    this.cleanup = () => {
      host.removeEventListener("keydown", onKey);
      host.removeEventListener("focusout", onFocusOut);
      panel.removeEventListener("focusout", onFocusOut);
      field.ownerDocument.removeEventListener("pointerdown", onDown, true);
      field.ownerDocument.removeEventListener("keydown", onAnyKey, true);
    };
  }

  private hide(): void {
    this.cleanup?.();
    this.cleanup = null;
    this.ref?.dispose();
    this.ref = null;
  }

  private chips(): HTMLElement[] {
    const root = this.ref?.overlayElement;
    return root
      ? Array.from(root.querySelectorAll<HTMLButtonElement>("button"))
      : [];
  }
}

export const DSW_INSERT_PANEL = [DswInsertPanelComponent] as const;
