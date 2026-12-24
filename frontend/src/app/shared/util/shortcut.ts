// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
/** Matches a control that takes typing, or a list or select where the arrow keys belong to the control. */
const EDITABLE_SELECTOR =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='listbox']";

/** True when Ctrl, Meta or Alt is held: the key is a chord for the browser or the system, not a plain shortcut. Shift is not counted (it types `?` and `/` on some layouts). */
export function hasModifier(event: KeyboardEvent | MouseEvent): boolean {
  return event.ctrlKey || event.metaKey || event.altKey;
}

/** True for Ctrl or Meta held without Alt: the chord form of a shortcut (Ctrl+/ and the like). */
export function isCommandChord(event: KeyboardEvent): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey;
}

/** True when the event came from a field that takes typing, or a list or select that owns the arrow keys. */
export function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element && target.closest(EDITABLE_SELECTOR) !== null
  );
}
