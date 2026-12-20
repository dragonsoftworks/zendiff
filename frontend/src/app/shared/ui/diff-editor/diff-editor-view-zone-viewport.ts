import type * as Monaco from "monaco-editor/editor/editor.api.js";

export interface SideViewport {
  width: number | undefined;
  scrollLeft: number;
}

/** Visible width available to a view zone: content area minus vertical scrollbar. */
export function visibleZoneWidth(
  layout: Pick<
    Monaco.editor.EditorLayoutInfo,
    "contentWidth" | "verticalScrollbarWidth"
  >,
): number {
  return Math.max(0, layout.contentWidth - layout.verticalScrollbarWidth);
}

/** Counter-scroll transform that keeps a view zone pinned to the viewport's left edge. */
export function zoneScrollTransform(scrollLeft: number): string {
  return scrollLeft > 0 ? `translateX(${scrollLeft}px)` : "";
}

/** Constrains a view-zone content node to the visible width and pins it horizontally. */
export function applyZoneViewport(
  node: HTMLElement,
  width: number | undefined,
  scrollLeft: number,
): void {
  if (width !== undefined) {
    const px = `${width}px`;
    node.style.width = px;
    node.style.maxWidth = px;
  }
  node.style.transform = zoneScrollTransform(scrollLeft);
}

/**
 * Tracks an editor's visible content width and horizontal scroll offset so
 * view-zone content nodes stay wrapped to the viewport and pinned left.
 */
export function bindSideViewport(
  editor: Monaco.editor.IStandaloneCodeEditor,
  onChange: (next: SideViewport) => void,
): { state: SideViewport; disposables: Monaco.IDisposable[] } {
  const layout = editor.getLayoutInfo?.();
  const state: SideViewport = {
    width: layout !== undefined ? visibleZoneWidth(layout) : undefined,
    scrollLeft: editor.getScrollLeft?.() ?? 0,
  };
  const disposables: Monaco.IDisposable[] = [];
  if (typeof editor.onDidLayoutChange === "function") {
    disposables.push(
      editor.onDidLayoutChange((next) => {
        state.width = visibleZoneWidth(next);
        onChange(state);
      }),
    );
  }
  if (typeof editor.onDidScrollChange === "function") {
    disposables.push(
      editor.onDidScrollChange((event) => {
        if (event.scrollLeftChanged) {
          state.scrollLeft = event.scrollLeft;
          onChange(state);
        }
      }),
    );
  }
  return { state, disposables };
}
