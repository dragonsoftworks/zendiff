import { DestroyRef, LOCALE_ID, computed, effect, inject } from "@angular/core";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { FooterStatus } from "../../../core/shell/footer-status";
import { ShortcutHints } from "../../../core/shell/shortcut-hints";
import { SyncStatus } from "../../../core/shell/sync-status";
import { TopBar } from "../../../core/shell/top-bar";
import type { ReviewPageFacade } from "../data/review-page.facade";
import { reviewFooterSummary } from "../data/review-page.model";

/** Fills the shell slots (back link, connection, hints, footer) for the review page and clears them on destroy. Call in an injection context. */
export function registerReviewShell(
  facade: ReviewPageFacade,
  refresh: () => void,
): void {
  const topBar = inject(TopBar);
  const switcher = inject(ConnectionSwitcher);
  const hints = inject(ShortcutHints);
  const footer = inject(FooterStatus);
  const sync = inject(SyncStatus);
  const locale = inject(LOCALE_ID);
  topBar.setBack({
    label: $localize`:@@review.back:Back to Inbox`,
    shortcut: "Esc",
    route: "/review",
  });
  hints.setHints(
    $localize`:@@review.hints:↑/↓ j/k File · n/p Next change · ]/[ Next comment · u Unified/Split · v Viewed · / Filter · r Refresh · Esc Back`,
  );
  footer.setSource(
    computed(() =>
      reviewFooterSummary(facade.pullRequest(), facade.threadSummary(), locale),
    ),
  );
  sync.setSource({
    loadedAt: facade.loadedAt,
    refreshing: facade.refreshing,
    refresh,
  });
  effect(() => {
    topBar.setConnection(switcher.activeName() || undefined);
  });
  inject(DestroyRef).onDestroy(() => {
    topBar.setBack(undefined);
    topBar.setConnection(undefined);
    hints.setHints(undefined);
    footer.setSource(undefined);
    sync.setSource(undefined);
  });
}
