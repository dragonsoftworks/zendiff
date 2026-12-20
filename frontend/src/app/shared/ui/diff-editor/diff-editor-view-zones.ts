import type {
  EmbeddedViewRef,
  TemplateRef,
  ViewContainerRef,
} from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";
import {
  applyZoneViewport,
  bindSideViewport,
} from "./diff-editor-view-zone-viewport";
import type { SideViewport } from "./diff-editor-view-zone-viewport";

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

interface ManagedZone {
  spec: DiffViewZone;
  primaryEditor: DiffSide;
  primaryZoneId: string;
  primaryZone: Monaco.editor.IViewZone;
  spacerEditor: DiffSide | undefined;
  spacerZoneId: string | undefined;
  spacerZone: Monaco.editor.IViewZone | undefined;
  domNode: HTMLElement;
  contentNode: HTMLElement;
  viewRef: EmbeddedViewRef<{ $implicit: DiffViewZone }> | undefined;
  template: DiffZoneTemplate | undefined;
  hasSpacer: boolean;
}

interface PendingRemoval {
  side: DiffSide;
  zoneId: string;
}

interface PendingLayout {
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

/**
 * Manages Monaco diff-editor view zones, Angular embedded views rendered into
 * each zone DOM node, opposite-side alignment spacers in split mode, and
 * ResizeObserver-driven height updates without recreating the editor.
 */
export class DiffViewZoneManager {
  private readonly zones = new Map<string, ManagedZone>();
  private readonly observedNodes = new WeakMap<Element, string>();
  private readonly sideViewport = new Map<DiffSide, SideViewport>();
  private readonly viewportListeners: Monaco.IDisposable[] = [];
  private readonly resizeObserver: ResizeObserver | undefined;
  private readonly diffEditor: Monaco.editor.IStandaloneDiffEditor;
  private readonly viewContainerRef: ViewContainerRef;
  private mode: DiffMode = DiffMode.Split;

  constructor(
    diffEditor: Monaco.editor.IStandaloneDiffEditor,
    viewContainerRef: ViewContainerRef,
  ) {
    this.diffEditor = diffEditor;
    this.viewContainerRef = viewContainerRef;
    this.bindViewport(DiffSide.Original);
    this.bindViewport(DiffSide.Modified);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver((entries) =>
        this.handleResize(entries),
      );
    }
  }

  sync(
    specs: readonly DiffViewZone[],
    mode: DiffMode,
    template: DiffZoneTemplate | undefined,
  ): void {
    this.mode = mode;
    const nextIds = new Set(specs.map((spec) => spec.id));
    const removals: PendingRemoval[] = [];
    const layouts: PendingLayout[] = [];
    const lineChanges = this.getLineChanges();

    for (const [id, record] of this.zones) {
      if (!nextIds.has(id)) {
        this.collectRemoval(record, removals);
        this.destroyRecord(record);
        this.zones.delete(id);
      }
    }

    this.applyRemovals(removals);

    for (const spec of specs) {
      const existing = this.zones.get(spec.id);
      if (!existing) {
        const created = this.createRecord(spec, mode, template, lineChanges);
        this.zones.set(spec.id, created);
      } else {
        this.updateRecord(existing, spec, mode, template, lineChanges, layouts);
      }
    }

    this.applyLayouts(layouts);
  }

  syncSpacerPositions(): void {
    const lineChanges = this.getLineChanges();
    const layouts: PendingLayout[] = [];
    for (const record of this.zones.values()) {
      const desiredPrimaryLine =
        record.primaryEditor !== record.spec.side
          ? mapLineToOppositeSide(
              record.spec.afterLine,
              record.spec.side,
              lineChanges,
            )
          : Math.max(0, record.spec.afterLine);

      if (record.primaryZone.afterLineNumber !== desiredPrimaryLine) {
        record.primaryZone.afterLineNumber = desiredPrimaryLine;
        layouts.push({
          side: record.primaryEditor,
          zoneId: record.primaryZoneId,
        });
      }

      if (record.spacerZone && record.spacerEditor && record.spacerZoneId) {
        const desiredSpacerLine = mapLineToOppositeSide(
          record.spec.afterLine,
          record.spec.side,
          lineChanges,
        );
        if (record.spacerZone.afterLineNumber !== desiredSpacerLine) {
          record.spacerZone.afterLineNumber = desiredSpacerLine;
          layouts.push({
            side: record.spacerEditor,
            zoneId: record.spacerZoneId,
          });
        }
      }
    }
    this.applyLayouts(layouts);
  }

  /** Scrolls the zone into view and focuses its first focusable control. False when unknown. */
  reveal(id: string): boolean {
    const record = this.zones.get(id);
    if (!record) {
      return false;
    }
    const line = Math.max(1, record.primaryZone.afterLineNumber);
    this.editorFor(record.primaryEditor).revealLineInCenter(line);
    const target = record.contentNode.querySelector<HTMLElement>(
      "textarea, input, button, a[href], [tabindex]",
    );
    target?.focus({ preventScroll: true });
    return true;
  }

  dispose(): void {
    const removals: PendingRemoval[] = [];
    for (const record of this.zones.values()) {
      this.collectRemoval(record, removals);
      this.destroyRecord(record);
    }
    this.zones.clear();
    this.applyRemovals(removals);
    for (const listener of this.viewportListeners.splice(0)) {
      listener.dispose();
    }
    this.resizeObserver?.disconnect();
  }

  private bindViewport(side: DiffSide): void {
    const { state, disposables } = bindSideViewport(
      this.editorFor(side),
      (next) => this.applySideViewport(side, next),
    );
    this.sideViewport.set(side, state);
    this.viewportListeners.push(...disposables);
  }

  private applySideViewport(side: DiffSide, next: SideViewport): void {
    for (const record of this.zones.values()) {
      if (record.primaryEditor === side) {
        applyZoneViewport(record.contentNode, next.width, next.scrollLeft);
      }
    }
  }

  private applyRecordViewport(record: ManagedZone): void {
    const viewport = this.sideViewport.get(record.primaryEditor);
    applyZoneViewport(
      record.contentNode,
      viewport?.width,
      viewport?.scrollLeft ?? 0,
    );
  }

  private editorFor(side: DiffSide): Monaco.editor.IStandaloneCodeEditor {
    return side === DiffSide.Original
      ? this.diffEditor.getOriginalEditor()
      : this.diffEditor.getModifiedEditor();
  }

  private opposite(side: DiffSide): DiffSide {
    return side === DiffSide.Original ? DiffSide.Modified : DiffSide.Original;
  }

  private targetPrimaryEditor(spec: DiffViewZone, mode: DiffMode): DiffSide {
    return mode === DiffMode.Split ? spec.side : DiffSide.Modified;
  }

  private getLineChanges(): readonly Monaco.editor.ILineChange[] | null {
    return this.diffEditor.getLineChanges?.() ?? null;
  }

  private createRecord(
    spec: DiffViewZone,
    mode: DiffMode,
    template: DiffZoneTemplate | undefined,
    lineChanges: readonly Monaco.editor.ILineChange[] | null,
  ): ManagedZone {
    const domNode = document.createElement("div");
    domNode.className = "diff-editor-view-zone";
    domNode.dataset["zoneId"] = spec.id;

    const contentNode = document.createElement("div");
    contentNode.className = "diff-editor-view-zone-content";
    domNode.appendChild(contentNode);

    const viewRef = this.renderTemplate(contentNode, template, spec);
    const primaryEditor = this.targetPrimaryEditor(spec, mode);
    const viewport = this.sideViewport.get(primaryEditor);
    applyZoneViewport(contentNode, viewport?.width, viewport?.scrollLeft ?? 0);
    const primaryLine =
      primaryEditor !== spec.side
        ? mapLineToOppositeSide(spec.afterLine, spec.side, lineChanges)
        : Math.max(0, spec.afterLine);

    const primaryZone = this.buildZone(primaryLine, domNode, spec.heightPx);
    const primaryZoneId = this.addZone(primaryEditor, primaryZone);

    const record: ManagedZone = {
      spec,
      primaryEditor,
      primaryZoneId,
      primaryZone,
      spacerEditor: undefined,
      spacerZoneId: undefined,
      spacerZone: undefined,
      domNode,
      contentNode,
      viewRef,
      template,
      hasSpacer: false,
    };

    if (mode === DiffMode.Split) {
      this.attachSpacer(record, lineChanges);
    }

    this.observedNodes.set(contentNode, spec.id);
    this.resizeObserver?.observe(contentNode);
    return record;
  }

  private updateRecord(
    record: ManagedZone,
    spec: DiffViewZone,
    mode: DiffMode,
    template: DiffZoneTemplate | undefined,
    lineChanges: readonly Monaco.editor.ILineChange[] | null,
    layouts: PendingLayout[],
  ): void {
    record.spec = spec;
    this.syncTemplate(record, template, spec);

    const nextPrimaryEditor = this.targetPrimaryEditor(spec, mode);
    const primaryLine =
      nextPrimaryEditor !== spec.side
        ? mapLineToOppositeSide(spec.afterLine, spec.side, lineChanges)
        : Math.max(0, spec.afterLine);

    if (record.primaryEditor !== nextPrimaryEditor) {
      this.removeZone(record.primaryEditor, record.primaryZoneId);
      record.primaryEditor = nextPrimaryEditor;
      record.primaryZone.afterLineNumber = primaryLine;
      if (spec.heightPx !== undefined) {
        record.primaryZone.heightInPx = spec.heightPx;
      }
      record.primaryZoneId = this.addZone(
        record.primaryEditor,
        record.primaryZone,
      );
      this.applyRecordViewport(record);
    } else {
      let changed = false;
      if (record.primaryZone.afterLineNumber !== primaryLine) {
        record.primaryZone.afterLineNumber = primaryLine;
        changed = true;
      }
      if (
        spec.heightPx !== undefined &&
        record.primaryZone.heightInPx !== spec.heightPx
      ) {
        record.primaryZone.heightInPx = spec.heightPx;
        changed = true;
      }
      if (changed) {
        layouts.push({
          side: record.primaryEditor,
          zoneId: record.primaryZoneId,
        });
      }
    }

    this.syncSpacer(record, mode, lineChanges, layouts);
  }

  private syncSpacer(
    record: ManagedZone,
    mode: DiffMode,
    lineChanges: readonly Monaco.editor.ILineChange[] | null,
    layouts: PendingLayout[],
  ): void {
    const needSpacer = mode === DiffMode.Split;
    if (!needSpacer && record.hasSpacer) {
      if (record.spacerEditor && record.spacerZoneId) {
        this.removeZone(record.spacerEditor, record.spacerZoneId);
      }
      record.spacerEditor = undefined;
      record.spacerZoneId = undefined;
      record.spacerZone = undefined;
      record.hasSpacer = false;
      return;
    }

    if (needSpacer && !record.hasSpacer) {
      this.attachSpacer(record, lineChanges);
      return;
    }

    if (
      needSpacer &&
      record.spacerZone &&
      record.spacerEditor &&
      record.spacerZoneId
    ) {
      this.updateExistingSpacer(
        record,
        record.spacerZone,
        record.spacerEditor,
        record.spacerZoneId,
        lineChanges,
        layouts,
      );
    }
  }

  private updateExistingSpacer(
    record: ManagedZone,
    spacerZone: Monaco.editor.IViewZone,
    spacerEditor: DiffSide,
    spacerZoneId: string,
    lineChanges: readonly Monaco.editor.ILineChange[] | null,
    layouts: PendingLayout[],
  ): void {
    const targetSpacerEditor = this.opposite(record.spec.side);
    const spacerLine = mapLineToOppositeSide(
      record.spec.afterLine,
      record.spec.side,
      lineChanges,
    );
    if (spacerEditor !== targetSpacerEditor) {
      this.removeZone(spacerEditor, spacerZoneId);
      spacerZone.afterLineNumber = spacerLine;
      if (record.primaryZone.heightInPx !== undefined) {
        spacerZone.heightInPx = record.primaryZone.heightInPx;
      }
      record.spacerEditor = targetSpacerEditor;
      record.spacerZoneId = this.addZone(targetSpacerEditor, spacerZone);
      return;
    }
    let changed = false;
    if (spacerZone.afterLineNumber !== spacerLine) {
      spacerZone.afterLineNumber = spacerLine;
      changed = true;
    }
    if (
      record.primaryZone.heightInPx !== undefined &&
      spacerZone.heightInPx !== record.primaryZone.heightInPx
    ) {
      spacerZone.heightInPx = record.primaryZone.heightInPx;
      changed = true;
    }
    if (changed) {
      layouts.push({ side: spacerEditor, zoneId: spacerZoneId });
    }
  }

  private attachSpacer(
    record: ManagedZone,
    lineChanges: readonly Monaco.editor.ILineChange[] | null,
  ): void {
    const spacerEditor = this.opposite(record.spec.side);
    const spacerNode = document.createElement("div");
    spacerNode.className = "diff-editor-view-zone-spacer";
    spacerNode.dataset["spacerFor"] = record.spec.id;
    spacerNode.setAttribute("aria-hidden", "true");

    const spacerLine = mapLineToOppositeSide(
      record.spec.afterLine,
      record.spec.side,
      lineChanges,
    );
    const spacerZone = this.buildZone(
      spacerLine,
      spacerNode,
      record.primaryZone.heightInPx,
    );
    const spacerZoneId = this.addZone(spacerEditor, spacerZone);

    record.spacerEditor = spacerEditor;
    record.spacerZoneId = spacerZoneId;
    record.spacerZone = spacerZone;
    record.hasSpacer = true;
  }

  private buildZone(
    afterLineNumber: number,
    domNode: HTMLElement,
    heightPx: number | undefined,
  ): Monaco.editor.IViewZone {
    const zone: Monaco.editor.IViewZone = {
      afterLineNumber,
      domNode,
      showInHiddenAreas: true,
      suppressMouseDown: false,
    };
    if (heightPx !== undefined) {
      zone.heightInPx = heightPx;
    }
    return zone;
  }

  private renderTemplate(
    container: HTMLElement,
    template: DiffZoneTemplate | undefined,
    spec: DiffViewZone,
  ): EmbeddedViewRef<{ $implicit: DiffViewZone }> | undefined {
    if (!template) {
      return undefined;
    }
    const viewRef = this.viewContainerRef.createEmbeddedView(template, {
      $implicit: spec,
    });
    for (const node of viewRef.rootNodes) {
      container.appendChild(node);
    }
    viewRef.detectChanges();
    return viewRef;
  }

  private syncTemplate(
    record: ManagedZone,
    template: DiffZoneTemplate | undefined,
    spec: DiffViewZone,
  ): void {
    if (record.template === template) {
      if (record.viewRef) {
        record.viewRef.context.$implicit = spec;
        record.viewRef.markForCheck();
        record.viewRef.detectChanges();
      }
      return;
    }
    record.viewRef?.destroy();
    record.contentNode.replaceChildren();
    record.template = template;
    record.viewRef = this.renderTemplate(record.contentNode, template, spec);
  }

  private handleResize(entries: readonly ResizeObserverEntry[]): void {
    const layouts: PendingLayout[] = [];
    for (const entry of entries) {
      const id = this.observedNodes.get(entry.target);
      if (!id) {
        continue;
      }
      const record = this.zones.get(id);
      if (!record) {
        continue;
      }
      const target = entry.target as HTMLElement;
      // scrollHeight also counts content that overflows the box (margins, open composers).
      const height = Math.ceil(
        Math.max(entry.contentRect.height, target.scrollHeight ?? 0),
      );
      if (height <= 0 || record.primaryZone.heightInPx === height) {
        continue;
      }
      record.primaryZone.heightInPx = height;
      layouts.push({
        side: record.primaryEditor,
        zoneId: record.primaryZoneId,
      });
      if (
        this.mode === DiffMode.Split &&
        record.spacerZone &&
        record.spacerEditor &&
        record.spacerZoneId
      ) {
        record.spacerZone.heightInPx = height;
        layouts.push({
          side: record.spacerEditor,
          zoneId: record.spacerZoneId,
        });
      }
    }
    this.applyLayouts(layouts);
  }

  private addZone(side: DiffSide, zone: Monaco.editor.IViewZone): string {
    let zoneId = "";
    this.editorFor(side).changeViewZones((accessor) => {
      zoneId = accessor.addZone(zone);
    });
    return zoneId;
  }

  private removeZone(side: DiffSide, zoneId: string): void {
    this.editorFor(side).changeViewZones((accessor) => {
      accessor.removeZone(zoneId);
    });
  }

  private collectRemoval(
    record: ManagedZone,
    removals: PendingRemoval[],
  ): void {
    removals.push({ side: record.primaryEditor, zoneId: record.primaryZoneId });
    if (record.spacerEditor && record.spacerZoneId) {
      removals.push({ side: record.spacerEditor, zoneId: record.spacerZoneId });
    }
  }

  private applyRemovals(removals: readonly PendingRemoval[]): void {
    if (!removals.length) {
      return;
    }
    const orig = removals.filter((r) => r.side === DiffSide.Original);
    const mod = removals.filter((r) => r.side === DiffSide.Modified);
    if (orig.length) {
      this.editorFor(DiffSide.Original).changeViewZones((accessor) => {
        for (const r of orig) accessor.removeZone(r.zoneId);
      });
    }
    if (mod.length) {
      this.editorFor(DiffSide.Modified).changeViewZones((accessor) => {
        for (const r of mod) accessor.removeZone(r.zoneId);
      });
    }
  }

  private applyLayouts(layouts: readonly PendingLayout[]): void {
    if (!layouts.length) {
      return;
    }
    const orig = layouts.filter((l) => l.side === DiffSide.Original);
    const mod = layouts.filter((l) => l.side === DiffSide.Modified);
    if (orig.length) {
      this.editorFor(DiffSide.Original).changeViewZones((accessor) => {
        for (const l of orig) accessor.layoutZone(l.zoneId);
      });
    }
    if (mod.length) {
      this.editorFor(DiffSide.Modified).changeViewZones((accessor) => {
        for (const l of mod) accessor.layoutZone(l.zoneId);
      });
    }
  }

  private destroyRecord(record: ManagedZone): void {
    this.resizeObserver?.unobserve(record.contentNode);
    this.observedNodes.delete(record.contentNode);
    record.viewRef?.destroy();
  }
}
