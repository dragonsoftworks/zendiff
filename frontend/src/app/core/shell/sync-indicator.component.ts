import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  effect,
  inject,
} from "@angular/core";
import { MatTooltipModule } from "@angular/material/tooltip";
import { formatRelativeTime } from "../../shared/util/relative-time";
import { tickingClock } from "../../shared/util/ticking-clock";
import { CLOCK, SyncStatus } from "./sync-status";
import { DSW_BUTTON } from "../../shared/dsw/button/button";
import { DSW_ICON } from "../../shared/dsw/icon/icon.component";
import { DSW_LAYOUT } from "../../shared/dsw/layout/layout";
import { TruncateDirective } from "../../shared/dsw/truncate/truncate";

/** How often the relative sync time is recomputed. */
const TICK_MS = 30_000;

/** Top bar sync slot: `Synced {age}` (`Last synced {age}` while the rows are stale) and the refresh icon. */
@Component({
  selector: "app-sync-indicator",
  imports: [
    DSW_BUTTON,
    DSW_ICON,
    DSW_LAYOUT,
    MatTooltipModule,
    TruncateDirective,
  ],
  template: `
    <span dswCluster nowrap gap="label">
      <span class="synced" dswTruncate>{{ text() }}</span>
      <button
        dswButton="quiet"
        icon
        type="button"
        class="refresh"
        [attr.aria-label]="refreshLabel"
        [matTooltip]="refreshLabel"
        (click)="sync.refresh()"
      >
        <svg appIcon name="refresh-cw"></svg>
      </button>
    </span>
  `,
  styleUrl: "./sync-indicator.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncIndicator {
  protected readonly refreshLabel = $localize`:@@core.shell.refresh:Refresh`;

  protected readonly sync = inject(SyncStatus);
  private readonly clock = inject(CLOCK);
  private readonly locale = inject(LOCALE_ID);
  private readonly ticker = tickingClock(this.clock, TICK_MS);
  private readonly now = this.ticker.now;

  protected readonly text = computed(() => {
    if (this.sync.refreshing()) {
      return $localize`:@@core.shell.sync.refreshing:Refreshing…`;
    }
    const loadedAt = this.sync.loadedAt();
    if (loadedAt === undefined) {
      return $localize`:@@core.shell.sync.pending:Not synced yet`;
    }
    const stale = this.sync.stale();
    const minutes = Math.max(0, Math.floor((this.now() - loadedAt) / 60_000));
    if (minutes < 1) {
      return stale
        ? $localize`:@@core.shell.sync.stale-now:Last synced just now`
        : $localize`:@@core.shell.sync.now:Synced just now`;
    }
    const age = formatRelativeTime(loadedAt, this.now(), this.locale, {
      numeric: "always",
      minutesOnly: true,
    });
    return stale
      ? $localize`:@@core.shell.sync.stale-ago:Last synced ${age}:age:`
      : $localize`:@@core.shell.sync.ago:Synced ${age}:age:`;
  });

  constructor() {
    // Reading the sync time again right after a reload keeps "now" fresh.
    effect(() => {
      this.sync.loadedAt();
      this.ticker.refresh();
    });
  }
}
