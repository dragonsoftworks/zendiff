import {
  CdkVirtualScrollViewport,
  ScrollingModule,
} from "@angular/cdk/scrolling";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterRenderEffect,
  computed,
  inject,
  viewChild,
} from "@angular/core";
import type { ElementRef } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatButtonToggleModule } from "@angular/material/button-toggle";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { Router } from "@angular/router";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { SyncStatus } from "../../../core/shell/sync-status";
import { LucideCircleAlert, LucideSearch } from "@lucide/angular";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { QuickFilter, ReviewFacade } from "../data/review.facade";
import { isApplePlatform } from "../../../shared/util/platform";

/** Height in px of one list row; the viewport and the row style must agree. */
const ROW_HEIGHT = 44;

@Component({
  selector: "app-inbox-page",
  imports: [
    ErrorMessageComponent,
    LucideCircleAlert,
    LucideSearch,
    ScrollingModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  host: { "(document:keydown)": "onKey($event)" },
  templateUrl: "./inbox.page.html",
  styleUrl: "./inbox.page.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InboxPage {
  private readonly facade = inject(ReviewFacade);
  private readonly footer = inject(FooterStatus);
  private readonly hints = inject(ShortcutHints);
  private readonly sync = inject(SyncStatus);
  private readonly router = inject(Router);
  private readonly filterInput =
    viewChild<ElementRef<HTMLInputElement>>("filterInput");
  private readonly viewport = viewChild(CdkVirtualScrollViewport);

  protected readonly QuickFilter = QuickFilter;
  protected readonly rowHeight = ROW_HEIGHT;
  protected readonly shortcut = isApplePlatform() ? "⌘K" : "Ctrl+K";
  protected readonly text = this.facade.text;
  protected readonly quick = this.facade.quick;
  protected readonly selectedId = this.facade.selectedId;
  protected readonly allCount = this.facade.allCount;
  protected readonly mineCount = this.facade.mineCount;
  protected readonly rows = this.facade.rows;
  protected readonly initialLoading = this.facade.initialLoading;
  protected readonly empty = this.facade.empty;
  protected readonly stale = this.facade.stale;
  protected readonly tokenRejected = this.facade.tokenRejected;
  protected readonly skeletonRows = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly rejectedText = computed(() => {
    const name = this.facade.rejectedConnection()?.name;
    return name === undefined
      ? $localize`:@@review.rejected.unnamed:Azure DevOps rejected the token. It may have expired or been revoked.`
      : $localize`:@@review.rejected:Azure DevOps rejected the token for ${name}:name:. It may have expired or been revoked.`;
  });
  protected readonly bannerError = computed(() => {
    const error = this.facade.error();
    return error === undefined || this.tokenRejected() ? undefined : error;
  });
  protected readonly activeRowId = computed(() => {
    const id = this.selectedId();
    return id === undefined ? null : this.rowId(id);
  });

  constructor() {
    const status = computed(
      () => this.facade.selected()?.url ?? this.facade.statusMessage(),
    );
    this.footer.setSource(status);
    this.sync.setSource({
      loadedAt: this.facade.loadedAt,
      stale: this.facade.stale,
      refresh: () => this.facade.refresh(),
    });
    this.hints.setHints(
      $localize`:@@inbox.hints:↑↓ select · Enter open · / filter · o open in browser · r refresh`,
    );
    inject(DestroyRef).onDestroy(() => {
      this.footer.setSource(undefined);
      this.sync.setSource(undefined);
      this.hints.setHints(undefined);
    });
    afterRenderEffect(() => {
      this.facade.selectedId();
      this.scrollToSelected();
    });
  }

  protected rowId(id: number): string {
    return `pr-row-${id}`;
  }

  protected trackId(_index: number, pr: { id: number }): number {
    return pr.id;
  }

  protected onText(event: Event): void {
    this.facade.setText((event.target as HTMLInputElement).value);
  }

  protected onQuick(value: QuickFilter): void {
    this.facade.setQuick(value);
  }

  protected reconnect(): void {
    const id = this.facade.rejectedConnection()?.id;
    if (id !== undefined) {
      void this.router.navigate(["connections", id], {
        queryParams: { focus: "token" },
      });
    }
  }

  protected onSelect(id: number): void {
    this.facade.select(id);
  }

  /** Document-level shortcuts: focus and clear the filter, `r` refreshes, `o` opens the selected PR in the browser. */
  protected onKey(event: KeyboardEvent): void {
    const input = this.filterInput()?.nativeElement;
    const typing = event.target === input;
    if (event.key === "Escape" && typing) {
      this.facade.setText("");
      input?.blur();
    } else if (
      !typing &&
      (event.key === "/" ||
        (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)))
    ) {
      event.preventDefault();
      input?.focus();
    } else if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (event.key === "r") {
        this.facade.refresh();
      } else if (event.key === "o") {
        const url = this.facade.selected()?.url;
        if (url !== undefined) {
          // A plain anchor: the Tauri navigation handler sends it to the system browser.
          const link = document.createElement("a");
          link.href = url;
          link.click();
        }
      }
    }
  }

  /** Arrow, Home, End and Page keys move the selection; Enter keeps it. */
  protected onListKey(event: KeyboardEvent): void {
    const page = Math.max(
      1,
      Math.floor((this.viewport()?.getViewportSize() ?? 0) / ROW_HEIGHT) - 1,
    );
    switch (event.key) {
      case "ArrowDown":
        this.facade.move(1);
        break;
      case "ArrowUp":
        this.facade.move(-1);
        break;
      case "PageDown":
        this.facade.move(page);
        break;
      case "PageUp":
        this.facade.move(-page);
        break;
      case "Home":
        this.facade.move(-Infinity);
        break;
      case "End":
        this.facade.move(Infinity);
        break;
      case "Enter":
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  /** Scrolls the virtual viewport just far enough to show the selected row. */
  private scrollToSelected(): void {
    const viewport = this.viewport();
    const index = this.facade.selectedIndex();
    if (!viewport || index < 0) {
      return;
    }
    const top = index * ROW_HEIGHT;
    const visibleTop = viewport.measureScrollOffset();
    const visibleBottom = visibleTop + viewport.getViewportSize();
    if (top < visibleTop) {
      viewport.scrollToOffset(top);
    } else if (top + ROW_HEIGHT > visibleBottom) {
      viewport.scrollToOffset(top + ROW_HEIGHT - viewport.getViewportSize());
    }
  }
}
