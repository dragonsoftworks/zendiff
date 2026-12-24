// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-271-g2ab60fd8; rerun bin/preset.
import type {
  ConnectedPosition,
  FlexibleConnectedPositionStrategyOrigin,
  Overlay,
  OverlayRef,
  ScrollStrategy,
} from "@angular/cdk/overlay";
import { OverlayConfig } from "@angular/cdk/overlay";
import type { OutputRef } from "@angular/core";
import { Subscription } from "rxjs";

/** The px a panel keeps from every edge of the screen. */
export const DSW_POPOVER_MARGIN = 8;
export const DSW_POPOVER_MAX_WIDTH = `calc(100vw - ${2 * DSW_POPOVER_MARGIN}px)`;

/** Below the origin with start edges aligned; above when there is no room below; end-aligned when no room inline. */
export const DSW_POPOVER_POSITIONS: readonly ConnectedPosition[] = [
  { originX: "start", originY: "bottom", overlayX: "start", overlayY: "top" },
  { originX: "start", originY: "top", overlayX: "start", overlayY: "bottom" },
  { originX: "end", originY: "bottom", overlayX: "end", overlayY: "top" },
  { originX: "end", originY: "top", overlayX: "end", overlayY: "bottom" },
];

/** A panel at `origin`: the kit positions, pushed into the viewport and never wider than the screen. */
export function popoverOverlayConfig(
  overlay: Overlay,
  origin: FlexibleConnectedPositionStrategyOrigin,
  scrollStrategy: ScrollStrategy,
): OverlayConfig {
  return new OverlayConfig({
    hasBackdrop: false,
    maxWidth: DSW_POPOVER_MAX_WIDTH,
    positionStrategy: overlay
      .position()
      .flexibleConnectedTo(origin)
      .withPositions([...DSW_POPOVER_POSITIONS])
      .withViewportMargin(DSW_POPOVER_MARGIN)
      .withFlexibleDimensions(true)
      .withPush(true),
    scrollStrategy,
  });
}

/**
 * Subscriptions for an open popover overlay: Escape, outside pointer-down or click (ignoring the origin) and the
 * panel's own Close button, when it has one. Returns the subscription that removes every listener when the overlay closes.
 */
export function bindPopoverOverlay(
  ref: OverlayRef,
  origin: HTMLElement,
  document: Document,
  close: () => void,
  panelClosed?: OutputRef<void>,
): Subscription {
  const subs = new Subscription();
  if (panelClosed) {
    subs.add(
      panelClosed.subscribe(() => {
        close();
      }),
    );
  }
  subs.add(
    ref.keydownEvents().subscribe((event) => {
      // A field inside the popover that already used Escape (closing its own list) keeps the popover open.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      close();
    }),
  );
  subs.add(
    ref.outsidePointerEvents().subscribe((event) => {
      const target = event.target;
      if (target instanceof Node && origin.contains(target)) return;
      close();
    }),
  );
  const onPointerDown = (event: PointerEvent): void => {
    const target = event.target;
    if (
      target instanceof Node &&
      (origin.contains(target) || ref.overlayElement.contains(target))
    ) {
      return;
    }
    close();
  };
  document.addEventListener("pointerdown", onPointerDown, true);
  subs.add({
    unsubscribe: () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
    },
  });
  return subs;
}
