import type { DestroyRef } from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";

/**
 * Monaco colors for the diff view: surfaces and text from the app tokens
 * (`token(name)` reads a `--mat-sys-*` value), diff fills from the `--app-diff-*` tokens in styles.scss.
 * Calm by construction: no word borders, no diagonal hatch on alignment gaps,
 * no current-line highlight.
 */
export function diffThemeColors(
  token: (name: string) => string,
): Record<string, string> {
  const surface = token("--mat-sys-surface");
  const muted = token("--mat-sys-on-surface-variant");
  const none = token("--app-editor-none");
  return {
    "editor.background": surface,
    "editor.foreground": token("--mat-sys-on-surface"),
    "editorGutter.background": surface,
    "editorLineNumber.foreground": muted,
    "editorLineNumber.activeForeground": muted,
    "editor.lineHighlightBackground": none,
    "editor.lineHighlightBorder": none,
    "editor.selectionBackground": token("--mat-sys-primary-container"),
    "editorWidget.background": token("--mat-sys-surface-container"),
    "editorOverviewRuler.border": none,
    "diffEditor.insertedLineBackground": token("--app-diff-add-line"),
    "diffEditor.removedLineBackground": token("--app-diff-remove-line"),
    "diffEditor.insertedTextBackground": token("--app-diff-add-text"),
    "diffEditor.removedTextBackground": token("--app-diff-remove-text"),
    "diffEditorGutter.insertedLineBackground": token("--app-diff-add-line"),
    "diffEditorGutter.removedLineBackground": token("--app-diff-remove-line"),
    "diffEditor.insertedTextBorder": none,
    "diffEditor.removedTextBorder": none,
    "diffEditor.border": token("--mat-sys-outline-variant"),
    "diffEditor.diagonalFill": none,
    "diffEditor.unchangedRegionBackground": token(
      "--mat-sys-surface-container-low",
    ),
    "diffEditor.unchangedRegionForeground": muted,
    "diffEditor.unchangedCodeBackground": none,
    "diffEditor.unchangedRegionShadow": none,
  };
}

/**
 * Maps Monaco token scopes to the DSW `--dsw-syntax-*` palette tokens in
 * `dsw.theme.scss`. Every colour comes from CSS custom properties at theme
 * definition time so the diff editor and `monaco.editor.colorize()` share one source.
 */
export const SYNTAX_TOKEN_MAP: ReadonlyArray<readonly [string, string]> = [
  ["keyword", "--dsw-syntax-keyword"],
  ["string", "--dsw-syntax-string"],
  ["string.key.json", "--dsw-syntax-attribute"],
  ["string.value.json", "--dsw-syntax-string"],
  ["regexp", "--dsw-syntax-string"],
  ["number", "--dsw-syntax-number"],
  ["comment", "--dsw-syntax-comment"],
  ["type", "--dsw-syntax-type"],
  ["type.identifier", "--dsw-syntax-type"],
  ["predefined", "--dsw-syntax-type"],
  ["entity.name.function", "--dsw-syntax-function"],
  ["function", "--dsw-syntax-function"],
  ["support.function", "--dsw-syntax-function"],
  ["variable", "--dsw-syntax-variable"],
  ["constant", "--dsw-syntax-constant"],
  ["tag", "--dsw-syntax-tag"],
  ["attribute.name", "--dsw-syntax-attribute"],
  ["attribute.value", "--dsw-syntax-string"],
  ["attribute.value.number", "--dsw-syntax-number"],
  ["attribute.value.unit", "--dsw-syntax-number"],
  ["key", "--dsw-syntax-attribute"],
  ["operator", "--dsw-syntax-operator"],
  ["delimiter", "--dsw-syntax-punctuation"],
  ["annotation", "--dsw-syntax-meta"],
  ["meta", "--dsw-syntax-meta"],
  ["metatag", "--dsw-syntax-meta"],
  ["invalid", "--dsw-syntax-deleted"],
  ["deleted", "--dsw-syntax-deleted"],
  ["inserted", "--dsw-syntax-inserted"],
];

function stripHash(value: string): string {
  return value.trim().replace(/^#/, "");
}

/** Builds Monaco token theme rules from `--dsw-syntax-*` and surface tokens. */
export function diffThemeRules(
  token: (name: string) => string,
): Monaco.editor.ITokenThemeRule[] {
  const foreground = stripHash(token("--mat-sys-on-surface"));
  const background = stripHash(token("--mat-sys-surface"));
  const rules: Monaco.editor.ITokenThemeRule[] = [
    {
      token: "",
      ...(foreground ? { foreground } : {}),
      ...(background ? { background } : {}),
    },
    { token: "emphasis", fontStyle: "italic" },
    { token: "strong", fontStyle: "bold" },
  ];
  for (const [scope, cssVar] of SYNTAX_TOKEN_MAP) {
    const color = stripHash(token(cssVar));
    if (color) {
      rules.push({ token: scope, foreground: color });
    }
  }
  return rules;
}

function applyTheme(monaco: ThemeMonaco): void {
  const root = document.documentElement;
  const light = root.classList.contains("light");
  const style = getComputedStyle(root);
  const token = (name: string): string => style.getPropertyValue(name).trim();
  monaco.editor.defineTheme("zendiff", {
    base: light ? "vs" : "vs-dark",
    inherit: false,
    rules: diffThemeRules(token),
    colors: diffThemeColors(token),
  });
  monaco.editor.setTheme("zendiff");
}

/** The part of the Monaco namespace that themes are set through. */
export interface ThemeMonaco {
  readonly editor: Pick<typeof Monaco.editor, "defineTheme" | "setTheme">;
}

const observedMonaco = new WeakSet<ThemeMonaco>();

/**
 * Ensures the `"zendiff"` theme is defined and tracks `html.light` at most once
 * per Monaco instance (used by lazy `colorize()` callers outside a diff editor).
 */
export function ensureTheme(monaco: ThemeMonaco): void {
  if (observedMonaco.has(monaco)) {
    return;
  }
  observedMonaco.add(monaco);
  applyTheme(monaco);
  const observer = new MutationObserver(() => applyTheme(monaco));
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
}

/** Defines the dark and light themes from the palette and switches them with `html.light`. */
export function followTheme(
  monaco: typeof Monaco,
  destroyRef: DestroyRef,
): void {
  const apply = (): void => applyTheme(monaco);
  apply();
  const observer = new MutationObserver(apply);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  destroyRef.onDestroy(() => observer.disconnect());
}
