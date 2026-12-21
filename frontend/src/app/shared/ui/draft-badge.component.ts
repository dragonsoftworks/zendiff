import { ChangeDetectionStrategy, Component } from "@angular/core";

/** The "Draft" label shown next to a pull request title; one look everywhere. */
@Component({
  selector: "app-draft-badge",
  template: `<span class="draft" i18n="@@review.draft">Draft</span>`,
  styleUrl: "./draft-badge.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftBadgeComponent {}
