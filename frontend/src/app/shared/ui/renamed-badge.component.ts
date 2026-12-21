import { ChangeDetectionStrategy, Component } from "@angular/core";

/** The "Renamed" label of a changed file; one look in the file list and the diff header. */
@Component({
  selector: "app-renamed-badge",
  template: `<span class="renamed" i18n="@@review.file.kind.rename"
    >Renamed</span
  >`,
  styleUrl: "./renamed-badge.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RenamedBadgeComponent {}
