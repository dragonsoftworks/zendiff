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

/** Defines the dark and light themes from the palette and switches them with `html.light`. */
export function followTheme(
  monaco: typeof Monaco,
  destroyRef: DestroyRef,
): void {
  const root = document.documentElement;
  const apply = (): void => {
    const light = root.classList.contains("light");
    const style = getComputedStyle(root);
    monaco.editor.defineTheme("zendiff", {
      base: light ? "vs" : "vs-dark",
      inherit: true,
      rules: [],
      colors: diffThemeColors((name) => style.getPropertyValue(name).trim()),
    });
    monaco.editor.setTheme("zendiff");
  };
  apply();
  const observer = new MutationObserver(apply);
  observer.observe(root, { attributes: true, attributeFilter: ["class"] });
  destroyRef.onDestroy(() => observer.disconnect());
}
