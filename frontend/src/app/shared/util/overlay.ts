// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
/** Matches an open CDK overlay, dialog or menu: a key pressed inside one belongs to it, not to the page. */
const OVERLAY_SELECTOR =
  ".cdk-overlay-container, [role='dialog'], [role='menu']";

/** True when the event came from inside an open overlay. */
export function inOverlay(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(OVERLAY_SELECTOR) !== null;
}
