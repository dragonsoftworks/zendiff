import type * as Monaco from "monaco-editor/editor/editor.api.js";

export interface DiffModelPair {
  readonly original: Monaco.editor.ITextModel;
  readonly modified: Monaco.editor.ITextModel;
  language: string;
}

export interface AcquireModelResult {
  readonly entry: DiffModelPair;
  readonly evicted: DiffModelPair[];
  readonly reused: boolean;
}

export interface AcquireModelRequest {
  readonly key: string;
  readonly original: string;
  readonly modified: string;
  readonly language: string;
  readonly maxEntries: number;
  readonly activeKey?: string | undefined;
}

/**
 * Resolves a Monaco language id from a file path using Monaco's registered
 * languages (exact filename first, then longest matching extension).
 */
export function detectLanguageFromPath(
  monaco: typeof Monaco,
  path: string,
): string {
  const trimmed = path.trim();
  if (!trimmed) {
    return "plaintext";
  }
  const baseName = (trimmed.split(/[/\\]/).pop() ?? trimmed).toLowerCase();
  const languages = monaco.languages?.getLanguages?.() ?? [];

  for (const lang of languages) {
    const filenames = lang.filenames;
    if (filenames?.some((name) => name.toLowerCase() === baseName)) {
      return lang.id;
    }
  }

  let bestId: string | undefined;
  let bestLength = 0;
  for (const lang of languages) {
    for (const ext of lang.extensions ?? []) {
      const normalized = ext.toLowerCase();
      if (baseName.endsWith(normalized) && normalized.length > bestLength) {
        bestId = lang.id;
        bestLength = normalized.length;
      }
    }
  }
  return bestId ?? "plaintext";
}

/**
 * Small LRU cache of original/modified Monaco text model pairs keyed by file
 * key. Evicted pairs are returned so the caller can swap models on the editor
 * before disposing them.
 */
export class DiffModelCache {
  private readonly entries = new Map<string, DiffModelPair>();

  acquire(
    monaco: typeof Monaco,
    request: AcquireModelRequest,
  ): AcquireModelResult {
    const existing = this.entries.get(request.key);
    if (existing) {
      this.touch(request.key, existing);
      this.syncEntry(monaco, existing, request);
      const evicted = this.evictOverflow(request.maxEntries, request.key);
      return { entry: existing, evicted, reused: true };
    }

    const entry: DiffModelPair = {
      original: monaco.editor.createModel(request.original, request.language),
      modified: monaco.editor.createModel(request.modified, request.language),
      language: request.language,
    };
    this.entries.set(request.key, entry);
    const protectedKey = request.activeKey ?? request.key;
    const evicted = this.evictOverflow(
      request.maxEntries,
      request.key,
      protectedKey,
    );
    return { entry, evicted, reused: false };
  }

  get size(): number {
    return this.entries.size;
  }

  disposeAll(): void {
    for (const pair of this.entries.values()) {
      pair.original.dispose();
      pair.modified.dispose();
    }
    this.entries.clear();
  }

  private touch(key: string, entry: DiffModelPair): void {
    this.entries.delete(key);
    this.entries.set(key, entry);
  }

  private syncEntry(
    monaco: typeof Monaco,
    entry: DiffModelPair,
    request: AcquireModelRequest,
  ): void {
    if (entry.original.getValue() !== request.original) {
      entry.original.setValue(request.original);
    }
    if (entry.modified.getValue() !== request.modified) {
      entry.modified.setValue(request.modified);
    }
    if (entry.language !== request.language) {
      monaco.editor.setModelLanguage(entry.original, request.language);
      monaco.editor.setModelLanguage(entry.modified, request.language);
      entry.language = request.language;
    }
  }

  private evictOverflow(
    maxEntries: number,
    currentKey: string,
    protectedKey?: string,
  ): DiffModelPair[] {
    const limit = Math.max(1, maxEntries);
    const evicted: DiffModelPair[] = [];
    if (this.entries.size <= limit) {
      return evicted;
    }
    for (const [key, pair] of this.entries) {
      if (this.entries.size <= limit) {
        break;
      }
      if (key === currentKey || key === protectedKey) {
        continue;
      }
      this.entries.delete(key);
      evicted.push(pair);
    }
    return evicted;
  }
}
