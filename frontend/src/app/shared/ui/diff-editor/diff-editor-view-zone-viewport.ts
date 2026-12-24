import type * as Monaco from "monaco-editor/editor/editor.api.js";

export interface SideViewport {
  width: number;
  scrollLeft: number;
}

type ZoneLayout = Pick<
  Monaco.editor.EditorLayoutInfo,
  "contentWidth" | "verticalScrollbarWidth"
>;

/** The part of a side editor whose width and sideways scroll the zones follow. */
export interface ViewportEditor {
  getLayoutInfo(): ZoneLayout;
  getScrollLeft(): number;
  onDidLayoutChange(listener: (layout: ZoneLayout) => void): Monaco.IDisposable;
  onDidScrollChange(
    listener: (
      event: Pick<Monaco.IScrollEvent, "scrollLeft" | "scrollLeftChanged">,
    ) => void,
  ): Monaco.IDisposable;
}

/** Visible width available to a view zone: content area minus vertical scrollbar. */
export function visibleZoneWidth(layout: ZoneLayout): number {
  return Math.max(0, layout.contentWidth - layout.verticalScrollbarWidth);
}

/** Reports a side editor's visible zone width and sideways scroll, now and on every change. */
export function bindSideViewport(
  editor: ViewportEditor,
  onChange: (next: SideViewport) => void,
): Monaco.IDisposable[] {
  let state: SideViewport = {
    width: visibleZoneWidth(editor.getLayoutInfo()),
    scrollLeft: editor.getScrollLeft(),
  };
  const report = (next: SideViewport): void => {
    state = next;
    onChange(state);
  };
  report(state);
  return [
    editor.onDidLayoutChange((layout) =>
      report({ ...state, width: visibleZoneWidth(layout) }),
    ),
    editor.onDidScrollChange((event) => {
      if (event.scrollLeftChanged) {
        report({ ...state, scrollLeft: event.scrollLeft });
      }
    }),
  ];
}
