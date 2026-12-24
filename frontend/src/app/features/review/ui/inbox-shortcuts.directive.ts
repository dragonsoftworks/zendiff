import type { CdkVirtualScrollViewport } from "@angular/cdk/scrolling";
import { Directive, inject, input, ErrorHandler } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { Router } from "@angular/router";
import { inOverlay } from "../../../shared/util/overlay";
import { ReviewFacade } from "../data/review.facade";
import {
  ENTER_IGNORE_SEL,
  INBOX_SHORTCUTS,
  InboxShortcutAction,
  NAV_IGNORE_SEL,
  findDirectiveShortcut,
  isEditable,
  isInteractiveTarget,
} from "./shortcut-keymap";
import { ShortcutSheetDialogComponent } from "./shortcut-sheet-dialog.component";
import { DswDialog } from "../../../shared/dsw/dialog/dialog";

/** Document-level keyboard shortcuts and list navigation for the review inbox. */
@Directive({
  selector: "[appInboxShortcuts]",
  host: { "(document:keydown)": "onKey($event)" },
})
export class InboxShortcutsDirective {
  private readonly facade = inject(ReviewFacade);
  private readonly dialog = inject(MatDialog);
  private readonly sheetDialog = inject(DswDialog);
  private readonly router = inject(Router);
  private readonly errors = inject(ErrorHandler);

  readonly filterInput = input<HTMLInputElement | undefined>(undefined);
  readonly viewport = input<CdkVirtualScrollViewport | undefined>(undefined);
  readonly rowHeight = input.required<number>();

  protected onKey(event: KeyboardEvent): void {
    if (event.defaultPrevented || inOverlay(event.target)) {
      return;
    }
    const match = findDirectiveShortcut(event, INBOX_SHORTCUTS);
    if (match === undefined) {
      return;
    }
    const target = event.target;
    const input = this.filterInput();
    const typing = target === input || isEditable(target);
    if (match.action === InboxShortcutAction.Clear) {
      this.handleClear(target, input, typing);
      return;
    }
    if (
      target === input &&
      match.action === InboxShortcutAction.NavigateNext &&
      event.key === "ArrowDown"
    ) {
      this.enterList();
      event.preventDefault();
      return;
    }
    if (typing) {
      return;
    }
    if (
      match.action === InboxShortcutAction.NavigatePrev &&
      this.facade.selectedIndex() <= 0 &&
      input !== undefined &&
      !isInteractiveTarget(target, NAV_IGNORE_SEL)
    ) {
      input.focus();
      event.preventDefault();
      return;
    }
    if (this.dispatchAction(match.action, target, input)) {
      event.preventDefault();
    }
  }

  private handleClear(
    target: EventTarget | null,
    input: HTMLInputElement | undefined,
    typing: boolean,
  ): void {
    if (target === input || (!typing && this.facade.text().trim() !== "")) {
      this.facade.setText("");
      if (target === input) {
        input.blur();
      }
    }
  }

  private dispatchAction(
    action: InboxShortcutAction,
    target: EventTarget | null,
    input: HTMLInputElement | undefined,
  ): boolean {
    switch (action) {
      case InboxShortcutAction.Filter:
        input?.focus();
        return true;
      case InboxShortcutAction.Clear:
        return false;
      case InboxShortcutAction.Refresh:
        this.facade.refresh();
        return true;
      case InboxShortcutAction.OpenReview:
        return (
          !isInteractiveTarget(target, ENTER_IGNORE_SEL) && this.openReview()
        );
      case InboxShortcutAction.Sheet:
        if (this.dialog.openDialogs.length !== 0) {
          return false;
        }
        this.sheetDialog.open(ShortcutSheetDialogComponent);
        return true;
      case InboxShortcutAction.NavigateNext:
      case InboxShortcutAction.NavigatePrev:
      case InboxShortcutAction.PageNext:
      case InboxShortcutAction.PagePrev:
      case InboxShortcutAction.JumpStart:
      case InboxShortcutAction.JumpEnd:
        return this.handleNavAction(action, target);
    }
  }

  private handleNavAction(
    action:
      | InboxShortcutAction.NavigateNext
      | InboxShortcutAction.NavigatePrev
      | InboxShortcutAction.PageNext
      | InboxShortcutAction.PagePrev
      | InboxShortcutAction.JumpStart
      | InboxShortcutAction.JumpEnd,
    target: EventTarget | null,
  ): boolean {
    if (isInteractiveTarget(target, NAV_IGNORE_SEL)) {
      return false;
    }
    const page = Math.max(
      1,
      Math.floor((this.viewport()?.getViewportSize() ?? 0) / this.rowHeight()) -
        1,
    );
    switch (action) {
      case InboxShortcutAction.NavigateNext:
        this.facade.move(1);
        return true;
      case InboxShortcutAction.NavigatePrev:
        this.facade.move(-1);
        return true;
      case InboxShortcutAction.PageNext:
        this.facade.move(page);
        return true;
      case InboxShortcutAction.PagePrev:
        this.facade.move(-page);
        return true;
      case InboxShortcutAction.JumpStart:
        this.facade.move(-Infinity);
        return true;
      case InboxShortcutAction.JumpEnd:
        this.facade.move(Infinity);
        return true;
    }
  }

  /** Arrow Down in the filter moves focus onto the rows; the first row is selected when none is. */
  private enterList(): void {
    if (this.facade.selected() === undefined) {
      this.facade.move(-Infinity);
    }
    this.viewport()?.elementRef.nativeElement.focus();
  }

  private openReview(): boolean {
    const pr = this.facade.selected();
    if (pr === undefined) {
      return false;
    }
    this.router
      .navigate(["/review", pr.repositoryId, pr.id])
      .catch((error: unknown) => this.errors.handleError(error));
    return true;
  }
}
