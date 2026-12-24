import { DecimalPipe } from "@angular/common";
import {
  CdkVirtualScrollViewport,
  ScrollingModule,
} from "@angular/cdk/scrolling";
import {
  ErrorHandler,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterRenderEffect,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatButtonToggleModule } from "@angular/material/button-toggle";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatTooltip } from "@angular/material/tooltip";
import { MatInputModule } from "@angular/material/input";
import { Router } from "@angular/router";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { SyncStatus } from "../../../core/shell/sync-status";
import { HintPanelComponent } from "../../../shared/ui/hint-panel/hint-panel.component";
import type { HintItem } from "../../../shared/ui/hint-panel/hint-panel.component";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { RowSkeletonComponent } from "../../../shared/ui/row-skeleton/row-skeleton.component";
import { openExternalUrl } from "../../../shared/util/open-external-url";
import { isApplePlatform } from "../../../shared/util/platform";
import type { QuickFilter } from "../data/review.facade";
import {
  MyDecisionIcon,
  ReviewFacade,
  setRepoFilter,
} from "../data/review.facade";
import { InboxShortcutsDirective } from "../ui/inbox-shortcuts.directive";
import { DraftBadgeComponent } from "../../../shared/ui/draft-badge.component";
import { IconComponent } from "../../../shared/ui/icon/icon.component";
import { DSW_LIST } from "../../../shared/dsw/list/list.component";
import { DSW_TAG } from "../../../shared/dsw/tag/tag.component";

/** Height in px of one list row; the viewport and the row style must agree. */
const ROW_HEIGHT = 52;

/** What the list area shows; a failed first load shows only the banner above it. */
enum ListView {
  Loading = "loading",
  Failed = "failed",
  Empty = "empty",
  FilteredEmpty = "filtered-empty",
  Rows = "rows",
}

@Component({
  selector: "app-inbox-page",
  imports: [
    DraftBadgeComponent,
    MatTooltip,
    IconComponent,
    DecimalPipe,
    ErrorMessageComponent,
    InboxShortcutsDirective,
    ScrollingModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    HintPanelComponent,
    RowSkeletonComponent,
    DSW_LIST,
    DSW_TAG,
  ],
  templateUrl: "./inbox.page.html",
  styleUrl: "./inbox.page.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InboxPage {
  private readonly facade = inject(ReviewFacade);
  private readonly switcher = inject(ConnectionSwitcher);
  private readonly footer = inject(FooterStatus);
  private readonly hints = inject(ShortcutHints);
  private readonly sync = inject(SyncStatus);
  private readonly router = inject(Router);
  private readonly errors = inject(ErrorHandler);
  protected readonly viewport = viewChild(CdkVirtualScrollViewport);

  protected readonly rowHeight = ROW_HEIGHT;
  protected readonly DecisionIcon = MyDecisionIcon;
  protected readonly shortcut = isApplePlatform() ? "⌘K" : "Ctrl+K";
  protected readonly hintHeading = $localize`:@@review.inbox.hint.heading:Narrow the list with`;
  protected readonly hintItems: readonly HintItem[] = [
    {
      code: "repo:",
      insert: "repo:",
      text: $localize`:@@review.inbox.hint.repo:Only this repo`,
      example: "repo:harbor-api",
    },
    {
      code: "author:",
      insert: "author:",
      text: $localize`:@@review.inbox.hint.author:Only this author`,
      example: "author:dana",
    },
    {
      code: '"…"',
      insert: '"',
      text: $localize`:@@review.inbox.hint.quote:Quote names with spaces`,
      example: 'author:"Dana Dev"',
    },
  ];
  protected readonly hintOpen = signal(false);
  private readonly field = viewChild.required("field", { read: ElementRef });
  private readonly hint = viewChild.required(HintPanelComponent);
  private readonly filterInput =
    viewChild.required<ElementRef<HTMLInputElement>>("filterInput");
  protected readonly fieldElement = computed((): Element => {
    const el: unknown = this.field().nativeElement;
    if (!(el instanceof Element)) {
      throw new Error("Filter field origin is missing");
    }
    return el;
  });
  protected readonly text = this.facade.text;
  protected readonly quick = this.facade.quick;
  protected readonly quickFilters = this.facade.quickFilters;
  protected readonly selectedId = this.facade.selectedId;
  protected readonly rows = this.facade.rows;
  protected readonly initialLoading = this.facade.initialLoading;
  protected readonly loadFailed = this.facade.loadFailed;
  protected readonly empty = this.facade.empty;
  protected readonly filteredEmpty = this.facade.filteredEmpty;
  protected readonly ListView = ListView;
  protected readonly listView = computed((): ListView => {
    if (this.initialLoading()) return ListView.Loading;
    if (this.loadFailed()) return ListView.Failed;
    if (this.empty()) return ListView.Empty;
    if (this.filteredEmpty()) return ListView.FilteredEmpty;
    return ListView.Rows;
  });
  protected readonly tokenRejected = this.facade.tokenRejected;
  protected readonly skeletonRows = 8;
  protected readonly rejectedText = computed(() => {
    const provider =
      this.facade.rejectedProviderName() ||
      $localize`:@@review.inbox.provider.generic:The provider`;
    const name = this.facade.rejectedConnection()?.name;
    return name === undefined
      ? $localize`:@@review.inbox.rejected.unnamed:${provider}:provider: rejected the token. It may have expired or been revoked.`
      : $localize`:@@review.inbox.rejected:${provider}:provider: rejected the token for ${name}:name:. It may have expired or been revoked.`;
  });
  protected readonly bannerError = computed(() => {
    const error = this.facade.error();
    return error === undefined || this.tokenRejected() ? undefined : error;
  });
  protected readonly refreshLabel = $localize`:@@review.inbox.refresh:Refresh`;
  protected readonly retryLabel = computed(() =>
    this.bannerError()?.code === "review.not-found"
      ? this.refreshLabel
      : $localize`:@@review.inbox.retry:Retry`,
  );
  protected readonly emptyText = computed(() => {
    const scope = this.facade.activeConnectionName();
    return scope
      ? $localize`:@@review.inbox.empty.scoped:No open pull requests in ${scope}:scope:.`
      : $localize`:@@review.inbox.empty:No open pull requests.`;
  });
  protected readonly filteredEmptyText = computed(() => {
    const query = this.text().trim();
    return query
      ? $localize`:@@review.inbox.empty.filtered:No matches for "${query}:query:".`
      : $localize`:@@review.inbox.empty.quick:No pull requests match the selected filter.`;
  });
  protected readonly activeRowId = computed(
    () => this.facade.selected()?.rowId ?? null,
  );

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
      $localize`:@@review.inbox.hints:↑/↓ j/k Navigate · Enter/o Open · / Filter · r Refresh`,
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

  /** Sends the link to the system browser without selecting the row. */
  protected onOpenLink(event: Event, url: string): void {
    event.preventDefault();
    event.stopPropagation();
    openExternalUrl(url);
  }

  /** Sets `repo:` in the filter without opening the row or moving focus. */
  protected onFilterRepo(event: Event, repo: string): void {
    event.stopPropagation();
    this.facade.setText(setRepoFilter(this.facade.text(), repo));
  }

  protected trackId(_index: number, pr: { id: number }): number {
    return pr.id;
  }

  protected onText(event: Event): void {
    this.hintOpen.set(false);
    if (event.target instanceof HTMLInputElement)
      this.facade.setText(event.target.value);
  }

  /** The hints show only while the filter is empty. */
  protected openHint(): void {
    this.hintOpen.set(this.facade.text() === "");
  }

  protected onFilterBlur(event: FocusEvent): void {
    if (!this.hint().contains(event.relatedTarget)) {
      this.hintOpen.set(false);
    }
  }

  protected onFilterKey(event: KeyboardEvent): void {
    if (!this.hintOpen()) return;
    if (event.key === "Tab" && !event.shiftKey) {
      this.hint().focusFirst();
      event.preventDefault();
    } else if (event.key === "Escape") {
      this.hintOpen.set(false);
      event.preventDefault();
    }
  }

  protected onHintPicked(item: HintItem): void {
    const text = this.facade.text();
    const gap = text === "" || text.endsWith(" ") ? "" : " ";
    this.facade.setText(`${text}${gap}${item.insert}`);
    this.closeHint(true);
  }

  protected onHintDismissed(event: { readonly refocus: boolean }): void {
    this.closeHint(event.refocus);
  }

  private closeHint(refocus: boolean): void {
    if (refocus) {
      const input = this.filterInput().nativeElement;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
    this.hintOpen.set(false);
  }

  protected onQuick(value: QuickFilter): void {
    this.facade.setQuick(value);
  }

  protected refresh(): void {
    this.facade.refresh();
  }

  protected reconnect(): void {
    const id = this.facade.rejectedConnection()?.id ?? this.switcher.activeId();
    if (id === undefined) {
      this.go(["/connections"]);
      return;
    }
    this.go(["connections", id], { queryParams: { focus: "token" } });
  }

  /** A click on a row opens its review, like Enter. */
  protected onOpen(id: number): void {
    this.facade.select(id);
    const pr = this.facade.selected();
    if (pr !== undefined) {
      this.go(["/review", pr.repositoryId, pr.id]);
    }
  }

  private go(...to: Parameters<Router["navigate"]>): void {
    this.router
      .navigate(...to)
      .catch((e: unknown) => this.errors.handleError(e));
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
