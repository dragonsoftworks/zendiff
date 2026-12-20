import type { CdkVirtualScrollViewport } from "@angular/cdk/scrolling";
import { Directive, inject, input } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { ReviewFacade } from "../data/review.facade";
import { ShortcutSheetDialogComponent } from "./shortcut-sheet-dialog.component";

const OVERLAY_SEL = "[role='menu'], [role='dialog'], .cdk-overlay-pane";
const NAV_IGNORE_SEL =
  "mat-button-toggle-group, [role='radiogroup'], [role='tablist']";
const ENTER_IGNORE_SEL = `button, a, [role='button'], ${NAV_IGNORE_SEL}`;

/** Document-level keyboard shortcuts and list navigation for the review inbox. */
@Directive({
  selector: "[appInboxShortcuts]",
  host: { "(document:keydown)": "onKey($event)" },
})
export class InboxShortcutsDirective {
  private readonly facade = inject(ReviewFacade);
  private readonly dialog = inject(MatDialog);

  readonly filterInput = input<HTMLInputElement | undefined>(undefined);
  readonly viewport = input<CdkVirtualScrollViewport | undefined>(undefined);
  readonly rowHeight = input.required<number>();

  protected onKey(event: KeyboardEvent): void {
    if (event.defaultPrevented) {
      return;
    }
    const target = event.target;
    const input = this.filterInput();
    const inOverlay =
      target instanceof Element && target.closest(OVERLAY_SEL) !== null;
    const typing = target === input || isEditable(target);
    if (event.key === "Escape") {
      if (
        !inOverlay &&
        (target === input || (!typing && this.facade.text().trim() !== ""))
      ) {
        this.facade.setText("");
        if (target === input) input?.blur();
      }
      return;
    }
    if (typing || inOverlay) {
      return;
    }
    if (
      (event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey) ||
      (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey))
    ) {
      event.preventDefault();
      input?.focus();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (
      this.handleActionKey(event, target) ||
      this.handleNavKey(event, target)
    ) {
      event.preventDefault();
    }
  }

  private handleActionKey(
    event: KeyboardEvent,
    target: EventTarget | null,
  ): boolean {
    if (event.key === "r") {
      this.facade.refresh();
      return true;
    }
    if (event.key === "o") {
      this.openSelected();
      return true;
    }
    if (
      event.key === "Enter" &&
      !(target instanceof Element && target.closest(ENTER_IGNORE_SEL) !== null)
    ) {
      return this.openSelected();
    }
    if (event.key === "?" && this.dialog.openDialogs.length === 0) {
      this.dialog.open(ShortcutSheetDialogComponent);
      return true;
    }
    return false;
  }

  private openSelected(): boolean {
    const url = this.facade.selected()?.url;
    if (url === undefined) {
      return false;
    }
    // A plain anchor: the Tauri navigation handler sends it to the system browser.
    const link = document.createElement("a");
    link.href = url;
    link.click();
    return true;
  }

  private handleNavKey(
    event: KeyboardEvent,
    target: EventTarget | null,
  ): boolean {
    if (target instanceof Element && target.closest(NAV_IGNORE_SEL) !== null) {
      return false;
    }
    const page = Math.max(
      1,
      Math.floor((this.viewport()?.getViewportSize() ?? 0) / this.rowHeight()) -
        1,
    );
    const deltas: Partial<Record<string, number>> = {
      ArrowDown: 1,
      ArrowUp: -1,
      PageDown: page,
      PageUp: -page,
      Home: -Infinity,
      End: Infinity,
    };
    const delta = deltas[event.key];
    if (delta === undefined) return false;
    this.facade.move(delta);
    return true;
  }
}

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    (target.matches("input, textarea, select") ||
      (target instanceof HTMLElement && target.isContentEditable))
  );
}
