import {
  ChangeDetectionStrategy,
  Component,
  input,
  signal,
} from "@angular/core";
import { MatIconButton } from "@angular/material/button";
import { IconComponent } from "../icon/icon.component";

const COPIED_MS = 2000;

/** A markdown code block with a copy button; the projected `<pre>` soft-wraps. */
@Component({
  selector: "app-code-block",
  imports: [MatIconButton, IconComponent],
  template: `
    <div class="block">
      <ng-content />
      <button
        mat-icon-button
        type="button"
        class="copy"
        i18n-aria-label="@@markdown.copyCode"
        aria-label="Copy code"
        i18n-title="@@markdown.copyCode"
        title="Copy code"
        (click)="copy()"
      >
        <svg appIcon [name]="copied() ? 'check' : 'copy'" [size]="16"></svg>
      </button>
      <span class="sr-only" role="status" aria-live="polite">
        @if (copied()) {
          <ng-container i18n="@@markdown.copied">Copied</ng-container>
        }
      </span>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .block {
      position: relative;
    }
    .copy {
      position: absolute;
      top: var(--dsw-space-1);
      right: var(--dsw-space-1);
      color: var(--mat-sys-on-surface-variant);
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodeBlockComponent {
  readonly text = input.required<string>();
  protected readonly copied = signal(false);

  protected async copy(): Promise<void> {
    await navigator.clipboard.writeText(this.text());
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), COPIED_MS);
  }
}
