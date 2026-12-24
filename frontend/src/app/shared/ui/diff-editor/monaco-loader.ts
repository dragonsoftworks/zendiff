import {
  ErrorHandler,
  inject,
  Injectable,
  InjectionToken,
} from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";
import { loadStylesheet } from "../../util/load-stylesheet";

/** The kit's stylesheet linker; a token because it keeps a loaded sheet for the whole page. */
export const STYLESHEET_LOADER = new InjectionToken("stylesheet loader", {
  providedIn: "root",
  factory: () => loadStylesheet,
});

/**
 * Imports Monaco once per app (one shared promise), so a page can start the
 * import early and the first diff does not wait for it. A failed import is
 * retried by the next caller. A root service rather than a module variable, so
 * every TestBed gets its own load.
 */
@Injectable({ providedIn: "root" })
export class MonacoLoader {
  private readonly errors = inject(ErrorHandler);
  private readonly linkStylesheet = inject(STYLESHEET_LOADER);
  private loading: Promise<typeof Monaco> | undefined;

  load(): Promise<typeof Monaco> {
    this.loading ??= importMonaco(this.errors, this.linkStylesheet);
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
 * absolute path is the one that holds. The sheet is appended: a global app rule that
 * must beat one of Monaco's needs the higher specificity.
 * Settles on load, error or after a guard; the diff never waits longer.
 */
async function linkMonacoStylesheet(
  errors: ErrorHandler,
  linkStylesheet: typeof loadStylesheet,
): Promise<void> {
  let guard: ReturnType<typeof setTimeout> | undefined;
  const guarded = new Promise<void>((resolve) => {
    guard = setTimeout(resolve, STYLESHEET_GUARD_MS);
  });
  // A sheet that fails leaves the diff unstyled, which is still readable.
  const loaded = linkStylesheet(MONACO_STYLESHEET).catch((e: unknown) => {
    errors.handleError(e);
  });
  await Promise.race([loaded, guarded]);
  clearTimeout(guard);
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
  if (typeof document === "undefined" || !("fonts" in document)) return;
  await Promise.allSettled(
    CODE_FONT_FACES.map((face) => document.fonts.load(face)),
  );
}

async function importMonaco(
  errors: ErrorHandler,
  linkStylesheet: typeof loadStylesheet,
): Promise<typeof Monaco> {
  const [monaco] = await Promise.all([
    import("monaco-editor/editor/editor.api.js"),
    linkMonacoStylesheet(errors, linkStylesheet),
    loadCodeFonts(),
  ]);
  // Drops any measurement taken before the faces were ready.
  monaco.editor.remeasureFonts();
  // Registers the tokenizers (Java, YAML, shell, etc.) the language detection and colorize rely on.
  await import("monaco-editor/basic-languages/monaco.contribution.js");
  return monaco;
}
