import {
  CODE_FONT_FAMILY,
  diffEditorOptions,
  originalSideOptions,
} from "./diff-editor-options";

describe("diffEditorOptions", () => {
  const options = diffEditorOptions({ sideBySide: true });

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

  it("draws code in the bundled font, with the system stack as fallback", () => {
    expect(options.fontFamily).toBe(CODE_FONT_FAMILY);
    expect(CODE_FONT_FAMILY.startsWith('"JetBrains Mono", ')).toBe(true);
    expect(CODE_FONT_FAMILY).toContain("monospace");
  });

  it("never joins characters into ligatures", () => {
    expect(options.fontLigatures).toBe(false);
    expect(diffEditorOptions({ sideBySide: false }).fontLigatures).toBe(false);
    expect(options.fontWeight).toBe("600");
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

  it("uses 12px code on 18px lines, wrapped, with narrow gutters and no scrollbars", () => {
    expect(options).toMatchObject({
      fontSize: 12,
      wordWrap: "on",
      diffWordWrap: "on",
      wrappingIndent: "indent",
      lineHeight: 18,
      lineNumbersMinChars: 3,
      scrollbar: {
        vertical: "hidden",
        horizontal: "hidden",
        verticalScrollbarSize: 0,
        horizontalScrollbarSize: 0,
        useShadows: false,
      },
    });
  });
});

describe("originalSideOptions", () => {
  it("hides the scrollbars and the overview on the original side", () => {
    expect(originalSideOptions()).toMatchObject({
      overviewRulerLanes: 0,
      scrollbar: { vertical: "hidden", verticalScrollbarSize: 0 },
    });
  });
});
