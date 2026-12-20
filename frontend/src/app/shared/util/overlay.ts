/** Matches an open menu, dialog or CDK overlay: a key pressed inside one belongs to it, not to the page. */
export const OVERLAY_SELECTOR =
  "[role='menu'], [role='dialog'], .cdk-overlay-pane";

/** True when the event came from inside an open overlay. */
export function inOverlay(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(OVERLAY_SELECTOR) !== null;
}
