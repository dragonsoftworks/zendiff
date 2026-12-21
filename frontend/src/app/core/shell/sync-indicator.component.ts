import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  effect,
  inject,
  signal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatTooltipModule } from "@angular/material/tooltip";
import { formatRelativeTime } from "../../shared/util/relative-time";
import { CLOCK, SyncStatus } from "./sync-status";
import { IconComponent } from "../../shared/ui/icon/icon.component";

/** How often the relative sync time is recomputed. */
const TICK_MS = 30_000;

/** Top bar sync slot: `Synced {age}` (`Last synced {age}` while the rows are stale) and the refresh icon. */
@Component({
  selector: "app-sync-indicator",
  imports: [IconComponent, MatButtonModule, MatTooltipModule],
  template: `
    <span class="synced">{{ text() }}</span>
    <button
      mat-icon-button
      type="button"
      class="refresh"
      [attr.aria-label]="refreshLabel"
      [matTooltip]="refreshLabel"
      (click)="sync.refresh()"
    >
      <svg appIcon name="refresh-cw" [size]="18"></svg>
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 16px;
      min-width: 0;
    }
    .synced {
      min-width: 0;
      overflow: hidden;
      color: var(--mat-sys-on-surface-variant);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    button {
      flex: none;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncIndicator {
  protected readonly refreshLabel = $localize`:@@shell.refresh:Refresh`;

  protected readonly sync = inject(SyncStatus);
  private readonly clock = inject(CLOCK);
  private readonly locale = inject(LOCALE_ID);
  private readonly now = signal(this.clock());

  protected readonly text = computed(() => {
    if (this.sync.refreshing()) {
      return $localize`:@@shell.sync.refreshing:Refreshing…`;
    }
    const loadedAt = this.sync.loadedAt();
    if (loadedAt === undefined) {
      return $localize`:@@shell.sync.pending:Not synced yet`;
    }
    const stale = this.sync.stale();
    const minutes = Math.max(0, Math.floor((this.now() - loadedAt) / 60_000));
    if (minutes < 1) {
      return stale
        ? $localize`:@@shell.sync.stale-now:Last synced just now`
        : $localize`:@@shell.sync.now:Synced just now`;
    }
    const age = formatRelativeTime(loadedAt, this.now(), this.locale, {
      numeric: "always",
      minutesOnly: true,
    });
    return stale
      ? $localize`:@@shell.sync.stale-ago:Last synced ${age}:age:`
      : $localize`:@@shell.sync.ago:Synced ${age}:age:`;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(this.clock()), TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    // Reading the sync time again right after a reload keeps "now" fresh.
    effect(() => {
      this.sync.loadedAt();
      this.now.set(this.clock());
    });
  }
}
