import { ChangeDetectionStrategy, Component } from "@angular/core";

/** The "Draft" label shown next to a pull request title; one look everywhere. */
@Component({
  selector: "app-draft-badge",
  template: `<span class="draft" i18n="@@review.draft">Draft</span>`,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      align-items: center;
    }
    .draft {
      padding: 0 calc(var(--dsw-space-1) * 1.5);
      border-radius: var(--mat-sys-corner-small);
      background: var(--dsw-tag-bg);
      color: var(--dsw-tag-fg);
      font: var(--mat-sys-label-small);
      line-height: 1.636364;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftBadgeComponent {}
