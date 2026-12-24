import { ChangeDetectionStrategy, Component } from "@angular/core";
import { DSW_TAG } from "../../shared/dsw/tag/tag.component";

/** The "Draft" label shown next to a pull request title; one look everywhere. */
@Component({
  selector: "app-draft-badge",
  imports: [...DSW_TAG],
  template: `<dsw-tag tone="neutral" i18n="@@review.draft">Draft</dsw-tag>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftBadgeComponent {}
