import type { DestroyRef } from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";

const TRANSPARENT = "#00000000";

/**
 * Diff fills, copied from Radix Colors (MIT, https://www.radix-ui.com/colors):
 * `green` and `red`, light and dark scales. Lines get the pale step 3, changed
 * words step 4 (light) or 5 (dark).
 */
const DIFF_PALETTE = {
  light: {
    insertedLine: "#e6f6eb", // green3
    insertedText: "#d6f1df", // green4
    removedLine: "#feebec", // red3
    removedText: "#ffdbdc", // red4
  },
  dark: {
    insertedLine: "#121b17", // green3
    insertedText: "#113b29", // green5
    removedLine: "#291415", // red3
    removedText: "#500f1c", // red5
  },
} as const;

/**
 * Monaco colors for the diff view: surfaces and text from the app tokens
 * (`token(name)` reads a `--mat-sys-*` value), diff fills from `DIFF_PALETTE`.
 * Calm by construction: no word borders, no diagonal hatch on alignment gaps,
 * no current-line highlight, no scrollbar shadow.
 */
export function diffThemeColors(
  light: boolean,
  token: (name: string) => string,
): Record<string, string> {
  const diff = light ? DIFF_PALETTE.light : DIFF_PALETTE.dark;
  const surface = token("--mat-sys-surface");
  const muted = token("--mat-sys-on-surface-variant");
  return {
    "editor.background": surface,
    "editor.foreground": token("--mat-sys-on-surface"),
    "editorGutter.background": surface,
    "editorLineNumber.foreground": muted,
    "editorLineNumber.activeForeground": muted,
    "editor.lineHighlightBackground": TRANSPARENT,
    "editor.lineHighlightBorder": TRANSPARENT,
    "editor.selectionBackground": token("--mat-sys-primary-container"),
    "editorWidget.background": token("--mat-sys-surface-container"),
    "editorOverviewRuler.border": TRANSPARENT,
    "scrollbar.shadow": TRANSPARENT,
    "scrollbarSlider.background": withAlpha(token("--mat-sys-outline"), "33"),
    "scrollbarSlider.hoverBackground": withAlpha(
      token("--mat-sys-outline"),
      "59",
    ),
    "scrollbarSlider.activeBackground": withAlpha(
      token("--mat-sys-outline"),
      "80",
    ),
    "diffEditor.insertedLineBackground": diff.insertedLine,
    "diffEditor.removedLineBackground": diff.removedLine,
    "diffEditor.insertedTextBackground": diff.insertedText,
    "diffEditor.removedTextBackground": diff.removedText,
    "diffEditorGutter.insertedLineBackground": diff.insertedLine,
    "diffEditorGutter.removedLineBackground": diff.removedLine,
    "diffEditor.insertedTextBorder": TRANSPARENT,
    "diffEditor.removedTextBorder": TRANSPARENT,
    "diffEditor.border": token("--mat-sys-outline-variant"),
    "diffEditor.diagonalFill": TRANSPARENT,
    "diffEditor.unchangedRegionBackground": token(
      "--mat-sys-surface-container-low",
    ),
    "diffEditor.unchangedRegionForeground": muted,
    "diffEditor.unchangedCodeBackground": TRANSPARENT,
    "diffEditor.unchangedRegionShadow": TRANSPARENT,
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
      colors: diffThemeColors(light, (name) =>
        style.getPropertyValue(name).trim(),
      ),
    });
    monaco.editor.setTheme("zendiff");
  };
  apply();
  const observer = new MutationObserver(apply);
  observer.observe(root, { attributes: true, attributeFilter: ["class"] });
  destroyRef.onDestroy(() => observer.disconnect());
}

function withAlpha(raw: string, alphaHex: string): string {
  const s = raw.trim();
  const short = /^#([0-9a-f]{3})$/i.exec(s);
  if (short?.[1]) {
    const [r, g, b] = short[1].split("");
    return `#${r}${r}${g}${g}${b}${b}${alphaHex}`;
  }
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (hex?.[1]) return `#${hex[1]}${alphaHex}`;
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(s);
  if (!rgb) return s;
  const h = (v: string | undefined) =>
    Math.min(255, Number(v ?? 0))
      .toString(16)
      .padStart(2, "0");
  return `#${h(rgb[1])}${h(rgb[2])}${h(rgb[3])}${alphaHex}`;
}
