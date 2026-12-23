// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import type { OverlayRef } from "@angular/cdk/overlay";
import type { OutputRef } from "@angular/core";
import { Subscription } from "rxjs";

/**
 * Subscriptions for an open popover overlay: Escape, outside pointer-down or click (ignoring the origin) and the
 * panel's own Close button. Returns the subscription that removes every listener when the overlay closes.
 */
export function bindPopoverOverlay(
  ref: OverlayRef,
  origin: HTMLElement,
  document: Document,
  close: () => void,
  panelClosed: OutputRef<void>,
): Subscription {
  const subs = new Subscription();
  subs.add(
    panelClosed.subscribe(() => {
      queueMicrotask(close);
    }),
  );
  subs.add(
    ref.keydownEvents().subscribe((event) => {
      if (event.key !== "Escape") return;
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
