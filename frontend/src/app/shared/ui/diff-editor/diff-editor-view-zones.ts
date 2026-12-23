import type { EmbeddedViewRef, ViewContainerRef } from "@angular/core";
import type * as Monaco from "monaco-editor/editor/editor.api.js";
import {
  DiffMode,
  DiffSide,
  addEditorZone,
  applyZoneBatch,
  buildViewZone,
  measuredZoneHeight,
  primaryLineFor,
  removeEditorZone,
  targetPrimaryEditor,
} from "./diff-editor-view-zone-layout";
import type {
  DiffViewZone,
  DiffZoneTemplate,
  ManagedZone,
  PendingZoneRef,
} from "./diff-editor-view-zone-layout";
import {
  applyZoneViewport,
  bindSideViewport,
} from "./diff-editor-view-zone-viewport";
import type { SideViewport } from "./diff-editor-view-zone-viewport";

export { DiffMode, DiffSide };
export type { DiffViewZone, DiffZoneTemplate };

/**
 * Manages Monaco diff-editor view zones, Angular embedded views rendered into
 * each zone DOM node,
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
  private readonly editorFor = (
    side: DiffSide,
  ): Monaco.editor.IStandaloneCodeEditor =>
    side === DiffSide.Original
      ? this.diffEditor.getOriginalEditor()
      : this.diffEditor.getModifiedEditor();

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
    const nextIds = new Set(specs.map((spec) => spec.id));
    const removals: PendingZoneRef[] = [];
    const layouts: PendingZoneRef[] = [];
    const lineChanges = this.getLineChanges();

    for (const [id, record] of this.zones) {
      if (!nextIds.has(id)) {
        this.collectRemoval(record, removals);
        this.destroyRecord(record);
        this.zones.delete(id);
      }
    }

    applyZoneBatch(this.editorFor, removals, (accessor, zoneId) =>
      accessor.removeZone(zoneId),
    );

    for (const spec of specs) {
      const existing = this.zones.get(spec.id);
      const isNew = !existing;
      if (isNew) {
        const created = this.createRecord(spec, mode, template, lineChanges);
        this.zones.set(spec.id, created);
      } else {
        this.updateRecord(existing, spec, mode, template, lineChanges, layouts);
      }
    }

    this.applyLayouts(layouts);
  }

  /** Repositions every zone after Monaco recomputes the diff. */
  syncZonePositions(): void {
    const lineChanges = this.getLineChanges();
    const layouts: PendingZoneRef[] = [];
    for (const record of this.zones.values()) {
      const line = primaryLineFor(
        record.spec,
        record.primaryEditor,
        lineChanges,
      );
      if (record.primaryZone.afterLineNumber !== line) {
        record.primaryZone.afterLineNumber = line;
        layouts.push({
          side: record.primaryEditor,
          zoneId: record.primaryZoneId,
        });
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
    const removals: PendingZoneRef[] = [];
    for (const record of this.zones.values()) {
      this.collectRemoval(record, removals);
      this.destroyRecord(record);
    }
    this.zones.clear();
    applyZoneBatch(this.editorFor, removals, (accessor, zoneId) =>
      accessor.removeZone(zoneId),
    );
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

  private getLineChanges(): readonly Monaco.editor.ILineChange[] | null {
    return this.diffEditor.getLineChanges();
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
    // Monaco handles every mouse press in the editor (it focuses its own input and
    // starts a selection); presses inside a thread or composer belong to them.
    contentNode.addEventListener("mousedown", (event) =>
      event.stopPropagation(),
    );
    domNode.appendChild(contentNode);

    const viewRef = this.renderTemplate(contentNode, template, spec);
    const primaryEditor = targetPrimaryEditor(spec, mode);
    const viewport = this.sideViewport.get(primaryEditor);
    applyZoneViewport(contentNode, viewport?.width, viewport?.scrollLeft ?? 0);
    const primaryLine = primaryLineFor(spec, primaryEditor, lineChanges);

    const primaryZone = buildViewZone(primaryLine, domNode, spec.heightPx);
    const primaryZoneId = addEditorZone(
      this.editorFor(primaryEditor),
      primaryZone,
    );

    const record: ManagedZone = {
      spec,
      primaryEditor,
      primaryZoneId,
      primaryZone,
      domNode,
      contentNode,
      viewRef,
      template,
    };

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
    layouts: PendingZoneRef[],
  ): void {
    record.spec = spec;
    this.syncTemplate(record, template, spec);

    const nextPrimaryEditor = targetPrimaryEditor(spec, mode);
    const primaryLine = primaryLineFor(spec, nextPrimaryEditor, lineChanges);

    const editorChanged = record.primaryEditor !== nextPrimaryEditor;
    if (editorChanged) {
      removeEditorZone(
        this.editorFor(record.primaryEditor),
        record.primaryZoneId,
      );
      record.primaryEditor = nextPrimaryEditor;
      record.primaryZone.afterLineNumber = primaryLine;
      if (spec.heightPx !== undefined) {
        record.primaryZone.heightInPx = spec.heightPx;
      }
      record.primaryZoneId = addEditorZone(
        this.editorFor(record.primaryEditor),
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
    const layouts: PendingZoneRef[] = [];
    for (const entry of entries) {
      const id = this.observedNodes.get(entry.target);
      const record = id ? this.zones.get(id) : undefined;
      if (!record) {
        continue;
      }
      const height = measuredZoneHeight(entry);
      if (height <= 0 || record.primaryZone.heightInPx === height) {
        continue;
      }
      record.primaryZone.heightInPx = height;
      layouts.push({
        side: record.primaryEditor,
        zoneId: record.primaryZoneId,
      });
    }
    this.applyLayouts(layouts);
  }

  private collectRemoval(
    record: ManagedZone,
    removals: PendingZoneRef[],
  ): void {
    removals.push({ side: record.primaryEditor, zoneId: record.primaryZoneId });
  }

  private applyLayouts(layouts: readonly PendingZoneRef[]): void {
    applyZoneBatch(this.editorFor, layouts, (accessor, zoneId) =>
      accessor.layoutZone(zoneId),
    );
  }

  private destroyRecord(record: ManagedZone): void {
    this.resizeObserver?.unobserve(record.contentNode);
    this.observedNodes.delete(record.contentNode);
    record.viewRef?.destroy();
  }
}
