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

async function importMonaco(): Promise<typeof Monaco> {
  const monaco = await import("monaco-editor/editor/editor.api.js");
  // Registers the tokenizers (Java included) the language detection relies on.
  await import("monaco-editor/basic-languages/monaco.contribution.js");
  return monaco;
}
