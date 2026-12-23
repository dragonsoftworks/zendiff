import { DOCUMENT } from "@angular/common";
import { DestroyRef, Directive, inject, output } from "@angular/core";
import { inOverlay } from "../../../shared/util/overlay";
import {
  ENTER_IGNORE_SEL,
  NAV_IGNORE_SEL,
  REVIEW_SHORTCUTS,
  ReviewShortcutAction,
  findDirectiveShortcut,
  isEditable,
  isInteractiveTarget,
} from "./shortcut-keymap";

const FILTER_SEL = "input.files-filter";

/**
 * Document-level keyboard shortcuts for the review view (`UI.md` §5).
 * Emits typed actions from `REVIEW_SHORTCUTS`; `⌘Enter` / `Ctrl+Enter` stays in the composer.
 */
@Directive({
  selector: "[appReviewShortcuts]",
  host: { "(document:keydown)": "onKey($event)" },
})
export class ReviewShortcutsDirective {
  readonly shortcut = output<ReviewShortcutAction>();
  private readonly document = inject(DOCUMENT);
  /** Plain kit lists stop keyboard events before they bubble; handle their rows in capture. */
  private readonly onListKeydown = (event: KeyboardEvent): void => {
    if (
      event.target instanceof Element &&
      event.target.closest(
        ".dsw-list:not(.dsw-list-selectable) .list-items",
      ) !== null
    ) {
      this.onKey(event);
    }
  };

  constructor() {
    this.document.addEventListener("keydown", this.onListKeydown, true);
    inject(DestroyRef).onDestroy(() =>
      this.document.removeEventListener("keydown", this.onListKeydown, true),
    );
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.defaultPrevented || inOverlay(event.target)) {
      return;
    }
    const match = findDirectiveShortcut(event, REVIEW_SHORTCUTS);
    if (match === undefined) {
      return;
    }
    if (!this.allowed(event, match.entry.allowInTextField === true)) {
      return;
    }
    if (
      match.action === ReviewShortcutAction.ExpandThread &&
      isInteractiveTarget(event.target, ENTER_IGNORE_SEL)
    ) {
      return;
    }
    event.preventDefault();
    this.shortcut.emit(match.action);
  }

  /** Arrows work from the files filter but not from other fields or toggle groups; letters never from a field. */
  private allowed(event: KeyboardEvent, allowInTextField: boolean): boolean {
    const arrow = event.key.startsWith("Arrow");
    if (arrow && isInteractiveTarget(event.target, NAV_IGNORE_SEL)) {
      return false;
    }
    if (arrow && isInteractiveTarget(event.target, FILTER_SEL)) {
      return true;
    }
    return allowInTextField || !isEditable(event.target);
  }
}
