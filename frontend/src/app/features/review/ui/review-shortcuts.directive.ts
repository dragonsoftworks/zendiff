import { Directive, output } from "@angular/core";
import { inOverlay } from "../../../shared/util/overlay";
import {
  ENTER_IGNORE_SEL,
  REVIEW_SHORTCUTS,
  ReviewShortcutAction,
  findDirectiveShortcut,
  isEditable,
  isInteractiveTarget,
} from "./shortcut-keymap";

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

  protected onKey(event: KeyboardEvent): void {
    if (event.defaultPrevented || inOverlay(event.target)) {
      return;
    }
    const match = findDirectiveShortcut(event, REVIEW_SHORTCUTS);
    if (match === undefined) {
      return;
    }
    if (isEditable(event.target) && match.entry.allowInTextField !== true) {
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
}
