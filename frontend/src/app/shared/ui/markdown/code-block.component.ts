import { MatTooltip } from "@angular/material/tooltip";
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
} from "@angular/core";
import { MatIconButton } from "@angular/material/button";
import { ensureTheme } from "../diff-editor/diff-editor-theme";
import { MonacoLoader } from "../diff-editor/monaco-loader";
import { IconComponent } from "../icon/icon.component";

const COPIED_MS = 2000;

const FENCE_LANGUAGES: Readonly<Record<string, string>> = {
  ts: "typescript",
  typescript: "typescript",
  js: "javascript",
  java: "java",
  cs: "csharp",
  csharp: "csharp",
  // JSON colours with the JavaScript tokenizer: Monaco's JSON language brings its worker and icon font.
  json: "javascript",
  yaml: "yaml",
  yml: "yaml",
  sql: "sql",
  bash: "shell",
  sh: "shell",
  xml: "xml",
  html: "html",
  css: "css",
  scss: "scss",
  kotlin: "kotlin",
  py: "python",
  python: "python",
};

export interface CodeToken {
  readonly className: string;
  readonly text: string;
}

/** Maps a markdown fence language label to a Monaco language id, or undefined for plain text. */
export function mapFenceLanguage(
  language: string | undefined,
): string | undefined {
  if (!language) {
    return undefined;
  }
  const key = language.trim().toLowerCase();
  return Object.hasOwn(FENCE_LANGUAGES, key) ? FENCE_LANGUAGES[key] : undefined;
}

/**
 * Parses HTML returned by `monaco.editor.colorize()` into lines of safe
 * `{ className, text }` tokens for declarative rendering (no `innerHTML`,
 * no `bypassSecurityTrust*`). Drops the single trailing `<br/>` Monaco appends.
 */
export function parseColorizedLines(
  html: string,
): readonly (readonly CodeToken[])[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const lines: CodeToken[][] = [[]];
  const walk = (node: Node, inheritedClass: string): void => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const raw = child.nodeValue ?? "";
        if (raw.length > 0) {
          lines.at(-1)?.push({
            className: inheritedClass,
            // Monaco emits NBSP for spaces; regular spaces allow pre-wrap to break lines.
            text: raw.replaceAll("\u00a0", " "),
          });
        }
      } else if (child instanceof Element) {
        if (child.tagName === "BR") {
          lines.push([]);
        } else {
          const cls = child.getAttribute("class")?.trim() ?? inheritedClass;
          walk(child, cls);
        }
      }
    }
  };
  walk(doc.body, "");
  const last = lines.at(-1);
  if (lines.length > 1 && last !== undefined && last.length === 0) {
    lines.pop();
  }
  return lines;
}

/** A markdown code block with lazy Monaco syntax highlighting and a plain-text copy button. */
@Component({
  selector: "app-code-block",
  imports: [MatIconButton, MatTooltip, IconComponent],
  template: `
    <div class="block">
      <pre><code>@if (lines(); as colorized) {@for (line of colorized; track $index) {@for (token of line; track $index) {<span [class]="token.className">{{ token.text }}</span>}@if (!$last) {{{ "
" }}}}} @else {{{ text() }}}</code></pre>
      <button
        mat-icon-button
        type="button"
        class="copy"
        i18n-aria-label="@@markdown.copyCode"
        aria-label="Copy code"
        i18n-matTooltip="@@markdown.copyCodeTitle"
        matTooltip="Copy code"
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
    @use "../../../../../dsw.theme" as dsw;
    :host {
      display: block;
    }
    .block {
      position: relative;
    }
    pre {
      margin: 0 0 calc(var(--dsw-space-1) * 1.625);
      padding: var(--dsw-space-2);
      padding-right: calc(var(--dsw-space-1) * 10);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--mat-sys-corner-small);
      background: var(--mat-sys-surface-container);
    }
    pre code {
      @include dsw.code-block-type;
      padding: 0;
      border-radius: 0;
      background: transparent;
      color: var(--mat-sys-on-surface);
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
  readonly language = input<string>();
  protected readonly copied = signal(false);
  protected readonly lines = signal<
    readonly (readonly CodeToken[])[] | undefined
  >(undefined);

  private readonly monacoLoader = inject(MonacoLoader);

  constructor() {
    effect((onCleanup) => {
      const text = this.text();
      const languageId = mapFenceLanguage(this.language());
      this.lines.set(undefined);
      if (!languageId || !text) {
        return;
      }
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      void this.highlight(text, languageId, () => cancelled);
    });
  }

  private async highlight(
    text: string,
    languageId: string,
    isCancelled: () => boolean,
  ): Promise<void> {
    try {
      const monaco = await this.monacoLoader.load();
      if (isCancelled()) {
        return;
      }
      ensureTheme(monaco);
      const html = await monaco.editor.colorize(text, languageId, {});
      if (isCancelled()) {
        return;
      }
      this.lines.set(parseColorizedLines(html));
    } catch {
      // Keep plain text when Monaco fails to load or colorize.
    }
  }

  protected async copy(): Promise<void> {
    await navigator.clipboard.writeText(this.text());
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), COPIED_MS);
  }
}
