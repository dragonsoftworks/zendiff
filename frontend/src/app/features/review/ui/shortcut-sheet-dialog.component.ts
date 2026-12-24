import { ChangeDetectionStrategy, Component } from "@angular/core";
import { MatDialogModule } from "@angular/material/dialog";
import { isApplePlatform } from "../../../shared/util/platform";
import { DSW_BUTTON } from "../../../shared/dsw/button/button";
import { DSW_DIALOG } from "../../../shared/dsw/dialog/dialog";
import { EyebrowDirective } from "../../../shared/dsw/eyebrow/eyebrow";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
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
  imports: [
    DSW_BUTTON,
    DSW_DIALOG,
    DSW_LAYOUT,
    EyebrowDirective,
    MatDialogModule,
  ],
  template: `
    <h2 dswDialogTitle i18n="@@review.shortcuts.title">Keyboard shortcuts</h2>
    <div dswDialogContent dswStack>
      @for (section of sections; track section.id) {
        <section class="group" dswStack gap="label">
          <h3 dswEyebrow>{{ section.title }}</h3>
          <dl dswStack gap="label">
            @for (item of section.entries; track item.id) {
              <div
                dswSplit
                stackBelow="compact"
                startWidth="--dsw-menu-min-width"
              >
                <dt>
                  <kbd>{{ item.keys }}</kbd>
                </dt>
                <dd>{{ item.label }}</dd>
              </div>
            }
          </dl>
        </section>
      }
    </div>
    <div dswDialogActions>
      <button
        dswButton="quiet"
        type="button"
        mat-dialog-close
        i18n="@@review.shortcuts.close"
      >
        Close
      </button>
    </div>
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
