// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import type { OverlayRef } from "@angular/cdk/overlay";
import { Overlay, OverlayConfig } from "@angular/cdk/overlay";
import { ComponentPortal } from "@angular/cdk/portal";
import { DOCUMENT } from "@angular/common";
import type { TemplateRef } from "@angular/core";
import {
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
  output,
} from "@angular/core";
import type { Subscription } from "rxjs";
import {
  DSW_POPOVER_MARGIN,
  DSW_POPOVER_MAX_WIDTH,
  DSW_POPOVER_POSITIONS,
  DswPopoverComponent,
  DswPopoverTemplateDirective,
} from "./popover.component";
import { bindPopoverOverlay } from "./popover-overlay";

/** A box in viewport pixels: a `DOMRect`, `getBoundingClientRect()` or the caret rect of an editor selection. */
export interface DswPopoverRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Opens the kit popover at a rectangle instead of at its host: an editor selection, a caret or a map pin.
 * `openAt(rect | range)` places the panel on CDK flexible positions (below the rect, above when there is no room,
 * pushed into the viewport); a second call moves it. Dismissal, focus trap and `closed` match `dswPopoverTrigger`;
 * the host (the editor) counts as inside, so clicking it never closes the panel.
 *
 *     <div [dswPopoverAt]="link" #at="dswPopoverAt">…</div>
 *     <ng-template #link dswPopover>…</ng-template>
 */
@Directive({ selector: "[dswPopoverAt]", exportAs: "dswPopoverAt" })
export class DswPopoverAtDirective {
  /** The body template: a `TemplateRef` or its `dswPopover` directive reference. */
  readonly dswPopoverAt = input.required<
    TemplateRef<unknown> | DswPopoverTemplateDirective
  >();
  /** The popover dialog's accessible name. */
  readonly dswPopoverAtLabel = input("");
  /** Fires when the open popover closes, by the Close button, Escape, outside pointer-down or `close()`. */
  readonly closed = output();

  private readonly overlay = inject(Overlay);
  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private state: { ref: OverlayRef; subs: Subscription } | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.detach(false);
    });
  }

  /** Opens the popover at `target` (moves it when already open). */
  openAt(target: DswPopoverRect | Range): void {
    this.detach(false, false);
    const { x, y, width, height } =
      target instanceof Range ? target.getBoundingClientRect() : target;
    const ref = this.overlay.create(
      new OverlayConfig({
        hasBackdrop: false,
        maxWidth: DSW_POPOVER_MAX_WIDTH,
        positionStrategy: this.overlay
          .position()
          .flexibleConnectedTo({ x, y, width, height })
          .withPositions([...DSW_POPOVER_POSITIONS])
          .withViewportMargin(DSW_POPOVER_MARGIN)
          .withFlexibleDimensions(true)
          .withPush(true),
        scrollStrategy: this.overlay.scrollStrategies.reposition(),
      }),
    );
    const panel = ref.attach(new ComponentPortal(DswPopoverComponent));
    const body = this.dswPopoverAt();
    panel.setInput("label", this.dswPopoverAtLabel());
    panel.setInput(
      "content",
      body instanceof DswPopoverTemplateDirective ? body.templateRef : body,
    );
    panel.changeDetectorRef.detectChanges();
    this.state = {
      ref,
      subs: bindPopoverOverlay(
        ref,
        this.host,
        this.document,
        () => {
          this.close();
        },
        panel.instance.closed,
      ),
    };
  }

  /** Closes an open popover and returns focus to the host. */
  close(): void {
    this.detach(true);
  }

  private detach(focus: boolean, emit = true): void {
    const current = this.state;
    if (!current) return;
    this.state = null;
    current.subs.unsubscribe();
    current.ref.dispose();
    if (focus) this.host.focus();
    if (emit) this.closed.emit();
  }
}
