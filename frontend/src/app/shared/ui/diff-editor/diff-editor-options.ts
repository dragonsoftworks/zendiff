import type * as Monaco from "monaco-editor/editor/editor.api.js";

/**
 * Slim scrollbars: 10px, no shadows, no arrows. The vertical bar has no track
 * (the change map is gone) and its slider shows only on hover or while scrolling.
 */
const SCROLLBAR: Monaco.editor.IEditorScrollbarOptions = {
  vertical: "auto",
  verticalScrollbarSize: 10,
  horizontalScrollbarSize: 10,
  useShadows: false,
  verticalHasArrows: false,
  horizontalHasArrows: false,
};

/** Upper bound for the diff computation; Monaco falls back to a line diff after it. */
const MAX_DIFF_COMPUTATION_MS = 1000;

const HIDE_UNCHANGED_REGIONS = {
  enabled: true,
  contextLineCount: 3,
  minimumLineCount: 3,
  revealLineCount: 20,
} as const;

/** The user-facing choices the diff editor is created with. */
export interface DiffEditorChoices {
  readonly sideBySide: boolean;
  readonly readOnly: boolean;
  readonly ignoreTrimWhitespace: boolean;
}

/**
 * Options for the read-only review diff: nothing on screen that does not help
 * reading the change. No minimap, folding, rulers, whitespace marks, current-line
 * highlight, revert arrows or bracket/occurrence highlights; 12px code on an 18px
 * line, long lines wrapped (no horizontal scrolling); narrow gutters. No change
 * map: the diff-level overview and the overview ruler lanes are off.
 */
export function diffEditorOptions(
  choices: DiffEditorChoices,
): Monaco.editor.IStandaloneDiffEditorConstructionOptions {
  return {
    automaticLayout: true,
    readOnly: choices.readOnly,
    renderSideBySide: choices.sideBySide,
    ignoreTrimWhitespace: choices.ignoreTrimWhitespace,
    maxComputationTime: MAX_DIFF_COMPUTATION_MS,
    hideUnchangedRegions: { ...HIDE_UNCHANGED_REGIONS },
    renderOverviewRuler: false,
    renderMarginRevertIcon: false,
    renderGutterMenu: false,
    glyphMargin: true,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    fontSize: 12,
    lineHeight: 18,
    wordWrap: "on",
    diffWordWrap: "on",
    wrappingIndent: "indent",
    lineNumbersMinChars: 3,
    lineDecorationsWidth: 13,
    folding: false,
    minimap: { enabled: false },
    rulers: [],
    renderWhitespace: "none",
    renderLineHighlight: "none",
    renderValidationDecorations: "off",
    occurrencesHighlight: "off",
    selectionHighlight: false,
    matchBrackets: "never",
    guides: { indentation: false, bracketPairs: false },
    scrollBeyondLastLine: false,
    overviewRulerBorder: false,
    hideCursorInOverviewRuler: true,
    overviewRulerLanes: 0,
    scrollbar: { ...SCROLLBAR },
  };
}

/**
 * Options for the original (left) side: no vertical scrollbar;
 * Monaco keeps both sides' vertical scroll in sync, the modified side's
 * scrollbar drives both. Reapplied after every diff-level option change.
 */
export function originalSideOptions(): Monaco.editor.IEditorOptions {
  return {
    overviewRulerLanes: 0,
    scrollbar: { ...SCROLLBAR, vertical: "hidden", verticalScrollbarSize: 0 },
  };
}
