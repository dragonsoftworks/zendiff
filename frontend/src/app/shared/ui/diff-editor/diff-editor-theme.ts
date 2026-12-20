import type { DestroyRef } from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";

/** Defines the dark and light themes from the palette and switches them with `html.light`. */
export function followTheme(
  monaco: typeof Monaco,
  destroyRef: DestroyRef,
): void {
  const root = document.documentElement;
  const apply = (): void => {
    const light = root.classList.contains("light");
    const style = getComputedStyle(root);
    const color = (name: string): string => style.getPropertyValue(name).trim();
    monaco.editor.defineTheme("zendiff", {
      base: light ? "vs" : "vs-dark",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": color("--mat-sys-surface"),
        "editor.foreground": color("--mat-sys-on-surface"),
        "editorGutter.background": color("--mat-sys-surface"),
        "editorLineNumber.foreground": color("--mat-sys-on-surface-variant"),
        "editor.lineHighlightBackground": color(
          "--mat-sys-surface-container-low",
        ),
        "editor.selectionBackground": color("--mat-sys-primary-container"),
        "editorWidget.background": color("--mat-sys-surface-container"),
        "scrollbarSlider.background": withAlpha(
          color("--mat-sys-outline"),
          "80",
        ),
        "diffEditor.insertedTextBackground": withAlpha(
          color("--mat-sys-primary"),
          "40",
        ),
        "diffEditor.removedTextBackground": withAlpha(
          color("--mat-sys-error"),
          "40",
        ),
        "diffEditor.insertedLineBackground": color("--app-diff-add"),
        "diffEditor.removedLineBackground": color("--app-diff-remove"),
      },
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
