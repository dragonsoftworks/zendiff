import type { EmbeddedViewRef, TemplateRef } from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";

export enum DiffMode {
  Unified = "unified",
  Split = "split",
}

export enum DiffSide {
  Original = "original",
  Modified = "modified",
}

export interface DiffViewZone {
  readonly id: string;
  readonly side: DiffSide;
  readonly afterLine: number;
  readonly heightPx?: number;
}

export type DiffZoneTemplate = TemplateRef<{ $implicit: DiffViewZone }>;

export interface ManagedZone {
  spec: DiffViewZone;
  primaryEditor: DiffSide;
  primaryZoneId: string;
  primaryZone: Monaco.editor.IViewZone;
  domNode: HTMLElement;
  contentNode: HTMLElement;
  viewRef: EmbeddedViewRef<{ $implicit: DiffViewZone }> | undefined;
  template: DiffZoneTemplate | undefined;
}

export interface PendingZoneRef {
  side: DiffSide;
  zoneId: string;
}

function lineSpan(start: number, end: number): number {
  return end === 0 ? 0 : end - start + 1;
}

/**
 * Maps a 1-based line number from one diff side to the aligned line on the
 * opposite side using Monaco's computed line changes. Line 0 stays 0.
 */
export function mapLineToOppositeSide(
  line: number,
  side: DiffSide,
  lineChanges: readonly Monaco.editor.ILineChange[] | null | undefined,
): number {
  if (line <= 0 || !lineChanges?.length) {
    return Math.max(0, line);
  }
  let delta = 0;
  for (const change of lineChanges) {
    const srcStart =
      side === DiffSide.Original
        ? change.originalStartLineNumber
        : change.modifiedStartLineNumber;
    const srcEnd =
      side === DiffSide.Original
        ? change.originalEndLineNumber
        : change.modifiedEndLineNumber;
    const dstStart =
      side === DiffSide.Original
        ? change.modifiedStartLineNumber
        : change.originalStartLineNumber;
    const dstEnd =
      side === DiffSide.Original
        ? change.modifiedEndLineNumber
        : change.originalEndLineNumber;

    if (srcEnd > 0 && line < srcStart) {
      return Math.max(0, line + delta);
    }
    if (srcEnd === 0 && line <= srcStart) {
      return Math.max(0, line + delta);
    }
    if (srcEnd > 0 && line >= srcStart && line <= srcEnd) {
      if (dstEnd === 0) {
        return Math.max(0, dstStart);
      }
      return Math.min(dstEnd, dstStart + (line - srcStart));
    }
    delta += lineSpan(dstStart, dstEnd) - lineSpan(srcStart, srcEnd);
  }
  return Math.max(0, line + delta);
}

/** Split mode keeps zones on their own side; unified mode renders all on Modified. */
export function targetPrimaryEditor(
  spec: DiffViewZone,
  mode: DiffMode,
): DiffSide {
  return mode === DiffMode.Split ? spec.side : DiffSide.Modified;
}

/** The part of a side editor that view zones are added to and removed from. */
export type ZoneEditor = Pick<
  Monaco.editor.IStandaloneCodeEditor,
  "changeViewZones"
>;

/** Computes the line number on `targetEditor` corresponding to `spec`. */
export function primaryLineFor(
  spec: DiffViewZone,
  targetEditor: DiffSide,
  lineChanges: readonly Monaco.editor.ILineChange[] | null | undefined,
): number {
  return targetEditor === spec.side
    ? Math.max(0, spec.afterLine)
    : mapLineToOppositeSide(spec.afterLine, spec.side, lineChanges);
}

/** Constructs a Monaco view zone descriptor with optional fixed height. */
export function buildViewZone(
  afterLineNumber: number,
  domNode: HTMLElement,
  heightPx: number | undefined,
): Monaco.editor.IViewZone {
  const zone: Monaco.editor.IViewZone = {
    afterLineNumber,
    domNode,
    showInHiddenAreas: true,
    // Presses belong to the thread or composer: without this option Monaco neither
    // cancels them, focuses its input, nor starts a selection.
    suppressMouseDown: false,
  };
  if (heightPx !== undefined) {
    zone.heightInPx = heightPx;
  }
  return zone;
}

/** Measures the effective zone height, counting overflowing content (margins, open composers). */
export function measuredZoneHeight(entry: {
  readonly target: Element;
  readonly contentRect: Pick<DOMRectReadOnly, "height">;
}): number {
  const target = entry.target;
  const scrollHeight = target instanceof HTMLElement ? target.scrollHeight : 0;
  return Math.ceil(Math.max(entry.contentRect.height, scrollHeight));
}

/** Adds a single view zone to the given side editor and returns its assigned id. */
export function addEditorZone(
  editor: ZoneEditor,
  zone: Monaco.editor.IViewZone,
): string {
  let zoneId = "";
  editor.changeViewZones((accessor) => {
    zoneId = accessor.addZone(zone);
  });
  return zoneId;
}

/** Removes a single view zone from the given side editor. */
export function removeEditorZone(editor: ZoneEditor, zoneId: string): void {
  editor.changeViewZones((accessor) => {
    accessor.removeZone(zoneId);
  });
}

/** Applies batched removals or layouts grouped per side editor. */
export function applyZoneBatch(
  editorFor: (side: DiffSide) => ZoneEditor,
  refs: readonly PendingZoneRef[],
  op: (accessor: Monaco.editor.IViewZoneChangeAccessor, zoneId: string) => void,
): void {
  if (!refs.length) {
    return;
  }
  const orig = refs.filter((r) => r.side === DiffSide.Original);
  const mod = refs.filter((r) => r.side === DiffSide.Modified);
  if (orig.length) {
    editorFor(DiffSide.Original).changeViewZones((accessor) => {
      for (const r of orig) op(accessor, r.zoneId);
    });
  }
  if (mod.length) {
    editorFor(DiffSide.Modified).changeViewZones((accessor) => {
      for (const r of mod) op(accessor, r.zoneId);
    });
  }
}
