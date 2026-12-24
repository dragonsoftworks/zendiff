import type * as Monaco from "monaco-editor/editor/editor.api.js";
import type { DiffSide } from "./diff-editor-view-zones";

/** What a gutter decoration marks. */
export enum DiffDecorationKind {
  Thread = "thread",
  Outdated = "outdated",
}

/** A gutter and line marker over `startLine..endLine` (1-based, inclusive) of one side. */
export interface DiffDecoration {
  readonly id: string;
  readonly side: DiffSide;
  readonly startLine: number;
  readonly endLine: number;
  readonly kind: DiffDecorationKind;
}

export interface DiffLineClick {
  readonly side: DiffSide;
  readonly line: number;
}

export interface DiffLineSelection {
  readonly side: DiffSide;
  readonly startLine: number;
  readonly endLine: number;
}

export interface DiffSideEventCallbacks {
  readonly onLineClick: (event: DiffLineClick) => void;
  readonly onLineRangeSelect: (event: DiffLineSelection) => void;
}

const DECORATION_CLASS: Record<DiffDecorationKind, string> = {
  [DiffDecorationKind.Thread]: "diff-editor-thread",
  [DiffDecorationKind.Outdated]: "diff-editor-thread-outdated",
};

const ADD_GLYPH_CLASS = "diff-editor-add-glyph";

/** The part of the Monaco namespace the controller reads. */
export interface DecorationMonaco {
  readonly editor: {
    readonly MouseTargetType: {
      readonly GUTTER_GLYPH_MARGIN: number;
      readonly GUTTER_LINE_NUMBERS: number;
    };
  };
  readonly KeyCode: { readonly Escape: number };
}

export interface HoverEvent {
  readonly target: {
    readonly position: { readonly lineNumber: number } | null;
  };
}

export interface PressEvent {
  readonly target: HoverEvent["target"] & { readonly type: number };
}

export interface SelectionEvent {
  readonly selection: Parameters<typeof normalizeLineSelection>[1];
}

export interface KeyPressEvent {
  readonly keyCode: number;
  stopPropagation(): void;
}

export type DecorationCollection = Pick<
  Monaco.editor.IEditorDecorationsCollection,
  "set" | "clear"
>;

/** The part of a side editor the controller drives. */
export interface DecorationEditor {
  createDecorationsCollection(
    decorations: Monaco.editor.IModelDeltaDecoration[],
  ): DecorationCollection;
  onMouseMove(listener: (event: HoverEvent) => void): Monaco.IDisposable;
  onMouseLeave(listener: (event: unknown) => void): Monaco.IDisposable;
  onMouseDown(listener: (event: PressEvent) => void): Monaco.IDisposable;
  onDidChangeCursorSelection(
    listener: (event: SelectionEvent) => void,
  ): Monaco.IDisposable;
  onKeyDown(listener: (event: KeyPressEvent) => void): Monaco.IDisposable;
}

/** Converts domain decoration specs for one side into Monaco delta decorations. */
export function buildMarkerDecorations(
  decorations: readonly DiffDecoration[],
  side: DiffSide,
): Monaco.editor.IModelDeltaDecoration[] {
  return decorations
    .filter((d) => d.side === side)
    .map((d) => ({
      range: {
        startLineNumber: d.startLine,
        startColumn: 1,
        endLineNumber: Math.max(d.startLine, d.endLine),
        endColumn: 1,
      },
      options: {
        isWholeLine: true,
        glyphMarginClassName: `${DECORATION_CLASS[d.kind]}-glyph`,
        className: `${DECORATION_CLASS[d.kind]}-line`,
      },
    }));
}

/** Returns a normalized non-empty line range selection, or undefined for an empty caret. */
export function normalizeLineSelection(
  side: DiffSide,
  selection: Pick<
    Monaco.Selection,
    "startLineNumber" | "startColumn" | "endLineNumber" | "endColumn"
  >,
): DiffLineSelection | undefined {
  const isEmpty =
    selection.startLineNumber === selection.endLineNumber &&
    selection.startColumn === selection.endColumn;
  if (isEmpty) {
    return undefined;
  }
  return {
    side,
    startLine: Math.min(selection.startLineNumber, selection.endLineNumber),
    endLine: Math.max(selection.startLineNumber, selection.endLineNumber),
  };
}

/**
 * Manages Monaco gutter hover glyphs, line/gutter thread marker decorations,
 * and pointer/keyboard listeners for both sides of a diff editor.
 */
export class DiffEditorDecorations {
  private readonly hoverDecorations = new Map<DiffSide, DecorationCollection>();
  private readonly markerDecorations = new Map<
    DiffSide,
    DecorationCollection
  >();
  private readonly listeners: Monaco.IDisposable[] = [];
  private lastSelectionKey: string | undefined;
  private readonly callbacks: DiffSideEventCallbacks;

  constructor(callbacks: DiffSideEventCallbacks) {
    this.callbacks = callbacks;
  }

  attachSide(
    monaco: DecorationMonaco,
    sideEditor: DecorationEditor,
    side: DiffSide,
  ): void {
    this.hoverDecorations.set(side, sideEditor.createDecorationsCollection([]));
    this.markerDecorations.set(
      side,
      sideEditor.createDecorationsCollection([]),
    );

    if (typeof sideEditor.onMouseMove === "function") {
      this.listeners.push(
        sideEditor.onMouseMove((event) => {
          const line = event.target.position?.lineNumber;
          this.setHoverGlyph(side, line && line >= 1 ? line : undefined);
        }),
      );
    }
    if (typeof sideEditor.onMouseLeave === "function") {
      this.listeners.push(
        sideEditor.onMouseLeave(() => this.setHoverGlyph(side, undefined)),
      );
    }
    this.listenForGutterClicks(monaco, sideEditor, side);
    if (typeof sideEditor.onDidChangeCursorSelection === "function") {
      this.listeners.push(
        sideEditor.onDidChangeCursorSelection((event) =>
          this.handleSelectionChange(side, event.selection),
        ),
      );
    }
    if (typeof sideEditor.onKeyDown === "function") {
      this.listeners.push(
        sideEditor.onKeyDown((event) => {
          if (event.keyCode === monaco.KeyCode.Escape) {
            event.stopPropagation();
          }
        }),
      );
    }
  }

  /** A press on a line number or the glyph margin opens the composer on that line. */
  private listenForGutterClicks(
    monaco: DecorationMonaco,
    sideEditor: DecorationEditor,
    side: DiffSide,
  ): void {
    if (typeof sideEditor.onMouseDown === "function") {
      const { GUTTER_GLYPH_MARGIN, GUTTER_LINE_NUMBERS } =
        monaco.editor.MouseTargetType;
      this.listeners.push(
        sideEditor.onMouseDown((event) => {
          const line = event.target.position?.lineNumber;
          const type = event.target.type;
          const gutter =
            type === GUTTER_GLYPH_MARGIN || type === GUTTER_LINE_NUMBERS;
          if (gutter && line && line >= 1) {
            // Monaco focuses its own input after this event; opening the composer
            // on the next frame lets the composer take the focus.
            requestAnimationFrame(() =>
              this.callbacks.onLineClick({ side, line }),
            );
          }
        }),
      );
    }
  }

  apply(decorations: readonly DiffDecoration[]): void {
    for (const [side, collection] of this.markerDecorations) {
      collection.set(buildMarkerDecorations(decorations, side));
    }
  }

  clearHover(): void {
    for (const collection of this.hoverDecorations.values()) {
      collection.clear();
    }
  }

  resetSelection(): void {
    this.lastSelectionKey = undefined;
  }

  dispose(): void {
    this.clearHover();
    this.hoverDecorations.clear();
    for (const collection of this.markerDecorations.values()) {
      collection.clear();
    }
    this.markerDecorations.clear();
    for (const disposable of this.listeners.splice(0)) {
      disposable.dispose();
    }
    this.lastSelectionKey = undefined;
  }

  private setHoverGlyph(side: DiffSide, line: number | undefined): void {
    const collection = this.hoverDecorations.get(side);
    if (!collection) {
      return;
    }
    if (line === undefined) {
      collection.clear();
      return;
    }
    collection.set([
      {
        range: {
          startLineNumber: line,
          startColumn: 1,
          endLineNumber: line,
          endColumn: 1,
        },
        options: {
          glyphMarginClassName: ADD_GLYPH_CLASS,
        },
      },
    ]);
  }

  private handleSelectionChange(
    side: DiffSide,
    selection: SelectionEvent["selection"],
  ): void {
    const normalized = normalizeLineSelection(side, selection);
    if (!normalized) {
      this.lastSelectionKey = undefined;
      return;
    }
    const selectionKey = `${normalized.side}:${normalized.startLine}:${normalized.endLine}`;
    if (this.lastSelectionKey === selectionKey) {
      return;
    }
    this.lastSelectionKey = selectionKey;
    this.callbacks.onLineRangeSelect(normalized);
  }
}
