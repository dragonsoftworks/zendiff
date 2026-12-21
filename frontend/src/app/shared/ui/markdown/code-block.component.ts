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
        i18n-title="@@markdown.copyCodeTitle"
        title="Copy code"
        (click)="copy()"
      >
        <svg appIcon [name]="copied() ? 'check' : 'copy'" [size]="16"></svg>
      </button>
      <span class="sr-only" role="status">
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
      --mat-icon-button-state-layer-size: var(--dsw-space-4);
      --mat-icon-button-icon-size: 1rem;
      width: var(--dsw-space-4);
      height: var(--dsw-space-4);
      color: var(--mat-sys-on-surface-variant);
    }
    .copy:hover {
      background: var(--mat-sys-surface-container-highest);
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
