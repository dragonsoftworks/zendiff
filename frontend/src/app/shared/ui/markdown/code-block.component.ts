import { MatTooltip } from "@angular/material/tooltip";
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
} from "@angular/core";
import { CardDirective } from "../../../shared/dsw/card/card";
import { CopyButtonComponent } from "../../../shared/dsw/copy-button/copy-button.component";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { ensureTheme } from "../diff-editor/diff-editor-theme";
import { MonacoLoader } from "../diff-editor/monaco-loader";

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
 * The HTML of `monaco.editor.colorize()` for a `<pre>`: without its trailing `<br/>`, and with
 * the NBSPs Monaco emits for spaces made regular, so pre-wrap can break lines.
 */
export function preformatted(html: string): string {
  return html.replace(/<br\/?>$/, "").replaceAll(/&#160;|&nbsp;|\u00a0/g, " ");
}

/** A markdown code block with lazy Monaco syntax highlighting and a plain-text copy button. */
@Component({
  selector: "app-code-block",
  imports: [CardDirective, CopyButtonComponent, DSW_LAYOUT, MatTooltip],
  template: `
    <div dswOverlap>
      @if (colorized(); as html) {
        <pre dswCard fill="filled"><code [innerHTML]="html"></code></pre>
      } @else {
        <pre dswCard fill="filled"><code>{{ text() }}</code></pre>
      }
      <div dswCluster justify="end" align="start" dswOverlapTop>
        <dsw-copy-button
          [text]="text()"
          label="Copy code"
          i18n-label="@@shared.markdown.copyCode"
          matTooltip="Copy code"
          i18n-matTooltip="@@shared.markdown.copyCodeTitle"
        />
      </div>
    </div>
  `,
  styleUrl: "./code-block.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodeBlockComponent {
  readonly text = input.required<string>();
  readonly language = input<string>();
  protected readonly colorized = signal<string | undefined>(undefined);

  private readonly monacoLoader = inject(MonacoLoader);

  constructor() {
    effect((onCleanup) => {
      const text = this.text();
      const languageId = mapFenceLanguage(this.language());
      this.colorized.set(undefined);
      if (!languageId || !text) {
        return;
      }
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      this.highlight(text, languageId, () => cancelled).catch((e: unknown) => {
        // Keep plain text when Monaco fails to load or colorize.
        console.warn("Code highlighting failed; showing plain text", e);
      });
    });
  }

  private async highlight(
    text: string,
    languageId: string,
    isCancelled: () => boolean,
  ): Promise<void> {
    const monaco = await this.monacoLoader.load();
    if (isCancelled()) {
      return;
    }
    ensureTheme(monaco);
    // Monaco is the app's single highlighter (one way per job); avoids adding highlight.js and reuses --dsw-syntax-*.
    const html = await monaco.editor.colorize(text, languageId, {});
    if (isCancelled()) {
      return;
    }
    this.colorized.set(preformatted(html));
  }
}
