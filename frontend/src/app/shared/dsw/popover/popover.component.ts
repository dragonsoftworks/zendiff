// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { A11yModule } from "@angular/cdk/a11y";
import type { ConnectedPosition, OverlayRef } from "@angular/cdk/overlay";
import { Overlay, OverlayConfig } from "@angular/cdk/overlay";
import { ComponentPortal } from "@angular/cdk/portal";
import { DOCUMENT, NgTemplateOutlet } from "@angular/common";
import type { ComponentRef } from "@angular/core";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  TemplateRef,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import {
  MAT_FORM_FIELD_DEFAULT_OPTIONS,
  type MatFormFieldDefaultOptions,
} from "@angular/material/form-field";
import type { Subscription } from "rxjs";
import { ButtonDirective } from "../button/button";
import { IconComponent } from "../icon/icon.component";
import { bindPopoverOverlay } from "./popover-overlay";

/** Below the origin with start edges aligned; above when there is no room below; end-aligned when no room inline. */
let seq = 0;

export const DSW_POPOVER_POSITIONS: readonly ConnectedPosition[] = [
  { originX: "start", originY: "bottom", overlayX: "start", overlayY: "top" },
  { originX: "start", originY: "top", overlayX: "start", overlayY: "bottom" },
  { originX: "end", originY: "bottom", overlayX: "end", overlayY: "top" },
  { originX: "end", originY: "top", overlayX: "end", overlayY: "bottom" },
];

/** Marks a template as a popover body: `<ng-template #link dswPopover>…</ng-template>`. */
@Directive({ selector: "ng-template[dswPopover]" })
export class DswPopoverTemplateDirective {
  readonly templateRef = inject<TemplateRef<unknown>>(TemplateRef);
}

/**
 * Opens the kit popover anchored to the host: `<button type="button" mat-button [dswPopoverTrigger]="link">…</button>` with
 * `<ng-template #link dswPopover>…</ng-template>`. It sits below or above the origin, pushed into the viewport;
 * outside pointer-down, Escape and the panel's Close button dismiss it, focus traps inside and returns to the origin,
 * and `closed` fires on every close path. No backdrop dimming.
 */
@Directive({
  selector: "[dswPopoverTrigger]",
  host: {
    "aria-haspopup": "dialog",
    "[attr.aria-expanded]": "isOpen() ? 'true' : 'false'",
    "(click)": "toggle()",
  },
})
export class DswPopoverTriggerDirective {
  /** The body template: a `TemplateRef` or its `dswPopover` directive reference. */
  /** The popover dialog's accessible name; default: the trigger's own label. */
  readonly dswPopoverLabel = input("");
  readonly dswPopoverTrigger = input.required<
    TemplateRef<unknown> | DswPopoverTemplateDirective
  >();
  /** Fires whenever the open popover closes, by the kit's Close button, Escape, outside pointer-down or the trigger. */
  readonly closed = output();

  private readonly overlay = inject(Overlay);
  private readonly origin =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private state: { ref: OverlayRef; subs: Subscription } | null = null;
  protected readonly isOpen = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.detach(false);
    });
  }

  /** Opens the popover below the origin (above when there is no room below). */
  open(): void {
    if (this.state) return;
    const ref = this.createOverlay();
    const panel = this.attachPanel(ref, this.dswPopoverTrigger());
    const subs = bindPopoverOverlay(
      ref,
      this.origin,
      this.document,
      () => this.close(),
      panel.instance.closed,
    );
    this.state = { ref, subs };
    this.isOpen.set(true);
  }

  /** Closes an open popover and returns focus to the origin. */
  close(): void {
    this.detach(true);
  }

  /** Closes the popover if open, opens it otherwise. */
  toggle(): void {
    if (this.state) this.close();
    else this.open();
  }

  private createOverlay(): OverlayRef {
    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo(this.origin)
      .withPositions([...DSW_POPOVER_POSITIONS])
      .withFlexibleDimensions(true)
      .withPush(true);
    return this.overlay.create(
      new OverlayConfig({
        hasBackdrop: false,
        positionStrategy,
        scrollStrategy: this.overlay.scrollStrategies.reposition(),
      }),
    );
  }

  private attachPanel(
    ref: OverlayRef,
    template: TemplateRef<unknown> | DswPopoverTemplateDirective,
  ): ComponentRef<DswPopoverComponent> {
    const panel = ref.attach(new ComponentPortal(DswPopoverComponent));
    if (!this.origin.id) this.origin.id = `dsw-popover-trigger-${(seq += 1)}`;
    panel.setInput("label", this.dswPopoverLabel());
    panel.setInput("labelledBy", this.origin.id);
    panel.setInput(
      "content",
      template instanceof DswPopoverTemplateDirective
        ? template.templateRef
        : template,
    );
    panel.changeDetectorRef.detectChanges();
    return panel;
  }

  private detach(focus: boolean): void {
    const current = this.state;
    if (!current) return;
    this.state = null;
    this.isOpen.set(false);
    current.subs.unsubscribe();
    current.ref.dispose();
    if (focus) this.origin.focus();
    this.closed.emit();
  }
}

/**
 * The popover panel: surface-container, outline-variant hairline, 2px corners, --dsw-popover-padding, --dsw-popover-gap
 * and max 24rem width. The kit small icon Close button sits at the top-right; focus is trapped with auto-capture.
 * Its fields default to Material outline appearance with dynamic subscript sizing at the theme density.
 * Use it through `[dswPopoverTrigger]` + `<ng-template dswPopover>`, not directly.
 */
@Component({
  selector: "dsw-popover",
  imports: [A11yModule, ButtonDirective, IconComponent, NgTemplateOutlet],
  providers: [
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: {
        appearance: "outline",
        subscriptSizing: "dynamic",
      } satisfies MatFormFieldDefaultOptions,
    },
  ],
  template: `
    <div
      class="panel"
      role="dialog"
      [attr.aria-label]="label()"
      [attr.aria-labelledby]="label() ? null : labelledBy()"
      cdkTrapFocus
      cdkTrapFocusAutoCapture
    >
      <div class="content">
        @if (content(); as template) {
          <ng-container
            [ngTemplateOutlet]="template"
            [ngTemplateOutletInjector]="injector"
          />
        } @else {
          <ng-content />
        }
      </div>
      <button
        dswButton="quiet"
        size="xs"
        icon
        class="close"
        type="button"
        aria-label="Close"
        i18n-aria-label="@@dsw.popover.close"
        (click)="close()"
      >
        <svg appIcon name="x"></svg>
      </button>
    </div>
  `,
  styleUrl: "./popover.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DswPopoverComponent {
  /** The body template when opened by the trigger; direct projection uses `<ng-content>`. */
  readonly content = input<TemplateRef<unknown>>();
  /** The dialog's accessible name; when empty, `labelledBy` (the trigger's id) names it. */
  readonly label = input("");
  /** The id of the element that names the dialog, set by the trigger. */
  readonly labelledBy = input<string | null>(null);
  /** Fires when the panel's Close button dismisses it. */
  readonly closed = output();

  protected readonly injector = inject(Injector);

  /** Emits `closed` for the panel's own Close button (the trigger disposes the overlay). */
  close(): void {
    this.closed.emit();
  }
}

/**
 * The popover's action row: `<div dswPopoverActions>…</div>`, end-aligned at the kit's control height.
 */
@Directive({
  selector: "[dswPopoverActions]",
  host: { class: "dsw-popover-actions" },
})
export class DswPopoverActionsDirective {}

export const DSW_POPOVER = [
  DswPopoverTriggerDirective,
  DswPopoverTemplateDirective,
  DswPopoverComponent,
  DswPopoverActionsDirective,
] as const;
