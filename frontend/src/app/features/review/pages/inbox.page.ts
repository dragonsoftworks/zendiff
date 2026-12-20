import { MyDecisionIcon } from "../data/my-decision";
import { DecimalPipe } from "@angular/common";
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
import { MatButtonModule } from "@angular/material/button";
import { MatButtonToggleModule } from "@angular/material/button-toggle";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { Router } from "@angular/router";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { SyncStatus } from "../../../core/shell/sync-status";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { isApplePlatform } from "../../../shared/util/platform";
import type { QuickFilter } from "../data/review.facade";
import { ReviewFacade } from "../data/review.facade";
import { InboxShortcutsDirective } from "../ui/inbox-shortcuts.directive";
import { IconComponent } from "../../../shared/ui/icon/icon.component";

/** Height in px of one list row; the viewport and the row style must agree. */
const ROW_HEIGHT = 44;

@Component({
  selector: "app-inbox-page",
  imports: [
    IconComponent,
    DecimalPipe,
    ErrorMessageComponent,
    InboxShortcutsDirective,
    ScrollingModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: "./inbox.page.html",
  styleUrls: ["./inbox.page.scss", "./inbox-skeleton.scss"],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InboxPage {
  private readonly facade = inject(ReviewFacade);
  private readonly switcher = inject(ConnectionSwitcher);
  private readonly footer = inject(FooterStatus);
  private readonly hints = inject(ShortcutHints);
  private readonly sync = inject(SyncStatus);
  private readonly router = inject(Router);
  protected readonly viewport = viewChild(CdkVirtualScrollViewport);

  protected readonly rowHeight = ROW_HEIGHT;
  protected readonly DecisionIcon = MyDecisionIcon;
  protected readonly shortcut = isApplePlatform() ? "⌘K" : "Ctrl+K";
  protected readonly text = this.facade.text;
  protected readonly quick = this.facade.quick;
  protected readonly quickFilters = this.facade.quickFilters;
  protected readonly selectedId = this.facade.selectedId;
  protected readonly rows = this.facade.rows;
  protected readonly initialLoading = this.facade.initialLoading;
  protected readonly loadFailed = this.facade.loadFailed;
  protected readonly empty = this.facade.empty;
  protected readonly filteredEmpty = this.facade.filteredEmpty;
  protected readonly tokenRejected = this.facade.tokenRejected;
  protected readonly skeletonRows = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly rejectedText = computed(() => {
    const provider =
      this.facade.rejectedProviderName() ||
      $localize`:@@review.provider.generic:The provider`;
    const name = this.facade.rejectedConnection()?.name;
    return name === undefined
      ? $localize`:@@review.rejected.unnamed:${provider}:provider: rejected the token. It may have expired or been revoked.`
      : $localize`:@@review.rejected:${provider}:provider: rejected the token for ${name}:name:. It may have expired or been revoked.`;
  });
  protected readonly bannerError = computed(() => {
    const error = this.facade.error();
    return error === undefined || this.tokenRejected() ? undefined : error;
  });
  protected readonly refreshLabel = $localize`:@@review.refresh:Refresh`;
  protected readonly retryLabel = computed(() =>
    this.bannerError()?.code === "review.not-found"
      ? this.refreshLabel
      : $localize`:@@review.retry:Retry`,
  );
  protected readonly emptyText = computed(() => {
    const scope = this.facade.activeConnectionName();
    return scope
      ? $localize`:@@review.empty.scoped:No open pull requests in ${scope}:scope:`
      : $localize`:@@review.empty:No open pull requests`;
  });
  protected readonly filteredEmptyText = computed(() => {
    const query = this.text().trim();
    return query
      ? $localize`:@@review.empty.filtered:No matches for "${query}:query:"`
      : $localize`:@@review.empty.quick:No pull requests match the selected filter`;
  });
  protected readonly activeRowId = computed(() => {
    const id = this.selectedId();
    return id === undefined ? null : this.rowId(id);
  });

  constructor() {
    this.footer.setSource(
      computed(
        () => this.facade.selected()?.url ?? this.facade.statusMessage(),
      ),
    );
    this.sync.setSource({
      loadedAt: this.facade.loadedAt,
      stale: this.facade.stale,
      refreshing: this.facade.refreshing,
      refresh: () => this.facade.refresh(),
    });
    this.hints.setHints(
      $localize`:@@inbox.hints:↑/↓ Navigate · Enter Open · / Filter · o Open in browser · r Refresh`,
    );
    inject(DestroyRef).onDestroy(() => {
      const offset = this.viewport()?.measureScrollOffset();
      if (offset !== undefined) {
        this.facade.setScrollOffset(offset);
      }
      this.footer.setSource(undefined);
      this.sync.setSource(undefined);
      this.hints.setHints(undefined);
    });
    let restoredScroll = false;
    afterRenderEffect(() => {
      this.facade.selectedId();
      const viewport = this.viewport();
      if (viewport && !restoredScroll) {
        restoredScroll = true;
        const saved = this.facade.scrollOffset();
        if (saved > 0) {
          viewport.scrollToOffset(saved);
          return;
        }
      }
      this.scrollToSelected();
    });
  }

  protected rowId(id: number): string {
    return `pr-row-${id}`;
  }

  protected openLabel(id: number): string {
    return $localize`:@@review.open.label:Open pull request #${id}:id: in browser`;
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

  protected refresh(): void {
    this.facade.refresh();
  }

  protected reconnect(): void {
    const id = this.facade.rejectedConnection()?.id ?? this.switcher.activeId();
    if (id !== undefined) {
      void this.router.navigate(["connections", id], {
        queryParams: { focus: "token" },
      });
    } else {
      void this.router.navigate(["/connections"]);
    }
  }

  protected onSelect(id: number): void {
    this.facade.select(id);
  }

  private scrollToSelected(): void {
    const viewport = this.viewport();
    const index = this.facade.selectedIndex();
    if (!viewport || index < 0) return;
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
