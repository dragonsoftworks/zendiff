import { ChangeDetectionStrategy, Component } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialogModule } from "@angular/material/dialog";
import { isApplePlatform } from "../../../shared/util/platform";

interface ShortcutEntry {
  readonly keys: string;
  readonly label: string;
}

/** Modal reference of the Inbox keyboard shortcuts (opened with `?`). */
@Component({
  selector: "app-shortcut-sheet-dialog",
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title i18n="@@review.shortcuts.title">Keyboard shortcuts</h2>
    <mat-dialog-content>
      <dl class="grid">
        @for (item of shortcuts; track item.keys) {
          <dt>
            <kbd>{{ item.keys }}</kbd>
          </dt>
          <dd>{{ item.label }}</dd>
        }
      </dl>
    </mat-dialog-content>
    <mat-dialog-actions [align]="'end'">
      <button
        mat-button
        type="button"
        mat-dialog-close
        i18n="@@review.shortcuts.close"
      >
        Close
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 8px 20px;
      margin: 0;
      align-items: center;
    }
    dt,
    dd {
      margin: 0;
    }
    kbd {
      padding: 2px 6px;
      border: 1px solid var(--mat-sys-outline);
      border-radius: 2px;
      font: var(--mat-sys-label-small);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShortcutSheetDialogComponent {
  private readonly filterKey = isApplePlatform() ? "/  ⌘K" : "/  Ctrl+K";

  protected readonly shortcuts: readonly ShortcutEntry[] = [
    {
      keys: this.filterKey,
      label: $localize`:@@review.shortcuts.filter:Focus filter`,
    },
    {
      keys: "↑ / ↓",
      label: $localize`:@@review.shortcuts.navigate:Move selection`,
    },
    {
      keys: "PgUp / PgDn",
      label: $localize`:@@review.shortcuts.page:Move selection by a page`,
    },
    {
      keys: "Home / End",
      label: $localize`:@@review.shortcuts.ends:Jump to first or last`,
    },
    {
      keys: "Esc",
      label: $localize`:@@review.shortcuts.clear:Clear filter`,
    },
    {
      keys: "r",
      label: $localize`:@@review.shortcuts.refresh:Refresh`,
    },
    {
      keys: "Enter / o",
      label: $localize`:@@review.shortcuts.open:Open in browser`,
    },
    {
      keys: "?",
      label: $localize`:@@review.shortcuts.sheet:Show shortcuts`,
    },
  ];
}
