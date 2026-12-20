import { ChangeDetectionStrategy, Component } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialogModule } from "@angular/material/dialog";
import { isApplePlatform } from "../../../shared/util/platform";
import { SHORTCUT_SECTIONS } from "./shortcut-keymap";

interface SheetSection {
  readonly id: string;
  readonly title: string;
  readonly entries: readonly {
    readonly id: string;
    readonly keys: string;
    readonly label: string;
  }[];
}

/** Modal reference of the Inbox and Review keyboard shortcuts (opened with `?`). */
@Component({
  selector: "app-shortcut-sheet-dialog",
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title i18n="@@review.shortcuts.title">Keyboard shortcuts</h2>
    <mat-dialog-content>
      @for (section of sections; track section.id) {
        <section class="group">
          <h3 class="group-title">{{ section.title }}</h3>
          <dl class="grid">
            @for (item of section.entries; track item.id) {
              <dt>
                <kbd>{{ item.keys }}</kbd>
              </dt>
              <dd>{{ item.label }}</dd>
            }
          </dl>
        </section>
      }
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
    .group + .group {
      margin-top: 16px;
    }
    .group-title {
      margin: 0 0 8px;
      font: var(--mat-sys-title-small);
      color: var(--mat-sys-on-surface-variant);
    }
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
      border-radius: var(--mat-sys-corner-small);
      font: var(--mat-sys-label-small);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShortcutSheetDialogComponent {
  private readonly apple = isApplePlatform();

  protected readonly sections: readonly SheetSection[] = SHORTCUT_SECTIONS.map(
    (section) => ({
      id: section.id,
      title: section.title(),
      entries: section.entries.map((entry) => ({
        id: entry.id,
        keys: entry.keys(this.apple),
        label: entry.label(),
      })),
    }),
  );
}
