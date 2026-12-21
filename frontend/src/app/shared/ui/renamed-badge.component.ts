import { ChangeDetectionStrategy, Component } from "@angular/core";

/** The "Renamed" label of a changed file; one look in the file list and the diff header. */
@Component({
  selector: "app-renamed-badge",
  template: `<span class="renamed" i18n="@@review.file.kind.rename"
    >Renamed</span
  >`,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      align-items: center;
    }
    .renamed {
      padding: calc(var(--dsw-space-1) * 0.25) calc(var(--dsw-space-1) * 1.5);
      border-radius: var(--mat-sys-corner-small);
      background: var(--dsw-tag-bg);
      color: var(--mat-sys-on-surface-variant);
      font-size: var(--mat-sys-label-small-size);
      font-weight: 500;
      line-height: 1.453488;
      white-space: nowrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RenamedBadgeComponent {}
