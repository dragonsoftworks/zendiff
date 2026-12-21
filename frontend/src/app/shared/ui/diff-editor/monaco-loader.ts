import { Injectable } from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";

/**
 * Imports Monaco once per app (one shared promise), so a page can start the
 * import early and the first diff does not wait for it. A failed import is
 * retried by the next caller. A root service rather than a module variable, so
 * every TestBed gets its own load.
 */
@Injectable({ providedIn: "root" })
export class MonacoLoader {
  private loading: Promise<typeof Monaco> | undefined;

  load(): Promise<typeof Monaco> {
    this.loading ??= importMonaco();
    this.loading.catch(() => (this.loading = undefined));
    return this.loading;
  }
}

/** Emitted by the `monaco` entry in the `styles` of angular.json (`inject: false`). */
const MONACO_STYLESHEET = "/monaco.css";
const STYLESHEET_GUARD_MS = 2000;

/**
 * Links Monaco's stylesheet. The CSS that Monaco's modules import is emitted by the
 * production build as unlinked files, and the desktop CSP (`base-uri 'none'`) blocks
 * `<base href>`, so a relative link would resolve against the current route. The
 * absolute URL is the one that holds. Prepended, so the app's own rules still win.
 * Settles on load, error or after a guard; the diff never waits longer.
 */
function linkMonacoStylesheet(): Promise<void> {
  if (document.querySelector(`link[href="${MONACO_STYLESHEET}"]`)) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = MONACO_STYLESHEET;
    const done = (): void => {
      clearTimeout(guard);
      resolve();
    };
    const guard = setTimeout(done, STYLESHEET_GUARD_MS);
    link.addEventListener("load", done, { once: true });
    link.addEventListener("error", done, { once: true });
    document.head.prepend(link);
  });
}

/** Both weights of the code font Monaco draws with (SemiBold text, ExtraBold for bold tokens). */
const CODE_FONT_FACES = [
  '600 12px "JetBrains Mono"',
  '800 12px "JetBrains Mono"',
];

/**
 * Monaco measures glyph widths when an editor is created; WebKit reports the fallback
 * font's widths until the face has loaded, which misplaces cursors, decorations and wraps.
 * Waits for the faces (a failed load keeps the fallback) before the first editor exists.
 */
async function loadCodeFonts(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.allSettled(
    CODE_FONT_FACES.map((face) => document.fonts.load(face)),
  );
}

async function importMonaco(): Promise<typeof Monaco> {
  const [monaco] = await Promise.all([
    import("monaco-editor/editor/editor.api.js"),
    linkMonacoStylesheet(),
    loadCodeFonts(),
  ]);
  // Drops any measurement taken before the faces were ready.
  monaco.editor.remeasureFonts();
  // Registers the tokenizers (Java, YAML, shell, etc.) and JSON language support.
  await Promise.all([
    import("monaco-editor/basic-languages/monaco.contribution.js"),
    import("monaco-editor/languages/features/json/register.js"),
  ]);
  return monaco;
}
