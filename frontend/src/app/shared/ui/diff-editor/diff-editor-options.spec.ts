import { diffEditorOptions, originalSideOptions } from "./diff-editor-options";

describe("diffEditorOptions", () => {
  const options = diffEditorOptions({
    sideBySide: true,
    readOnly: true,
    ignoreTrimWhitespace: false,
  });

  it("passes the user choices through", () => {
    expect(options).toMatchObject({
      renderSideBySide: true,
      readOnly: true,
      ignoreTrimWhitespace: false,
      maxComputationTime: 1000,
      glyphMargin: true,
      hideUnchangedRegions: { enabled: true },
    });
  });

  it("drops chrome that does not help reading the change", () => {
    expect(options).toMatchObject({
      renderOverviewRuler: false,
      renderMarginRevertIcon: false,
      minimap: { enabled: false },
      folding: false,
      rulers: [],
      renderWhitespace: "none",
      renderLineHighlight: "none",
      scrollBeyondLastLine: false,
      overviewRulerBorder: false,
    });
  });

  it("uses 12px code on 18px lines, wrapped, with narrow gutters and slim scrollbars", () => {
    expect(options).toMatchObject({
      fontSize: 12,
      wordWrap: "on",
      diffWordWrap: "on",
      wrappingIndent: "indent",
      lineHeight: 18,
      lineNumbersMinChars: 3,
      scrollbar: { verticalScrollbarSize: 10, useShadows: false },
    });
  });
});

describe("originalSideOptions", () => {
  it("hides the vertical scrollbar and the overview on the original side", () => {
    expect(originalSideOptions()).toMatchObject({
      overviewRulerLanes: 0,
      scrollbar: { vertical: "hidden", verticalScrollbarSize: 0 },
    });
  });
});
