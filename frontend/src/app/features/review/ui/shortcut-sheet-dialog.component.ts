import { ChangeDetectionStrategy, Component } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialogModule } from "@angular/material/dialog";
import { isApplePlatform } from "../../../shared/util/platform";
import { DSW_DIALOG } from "../../../shared/dsw/dialog/dialog";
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
  imports: [DSW_DIALOG, MatButtonModule, MatDialogModule],
  template: `
    <h2 dswDialogTitle i18n="@@review.shortcuts.title">Keyboard shortcuts</h2>
    <div dswDialogContent>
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
    </div>
    <div dswDialogActions>
      <button
        mat-button
        type="button"
        mat-dialog-close
        i18n="@@review.shortcuts.close"
      >
        Close
      </button>
    </div>
  `,
  styleUrl: "./shortcut-sheet-dialog.component.scss",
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
