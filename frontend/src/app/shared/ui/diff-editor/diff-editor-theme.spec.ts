import {
  SYNTAX_TOKEN_MAP,
  diffThemeColors,
  diffThemeRules,
  ensureTheme,
} from "./diff-editor-theme";
import type * as Monaco from "monaco-editor/editor/editor.api.js";

const TRANSPARENT = "#00000000";
const tokens: Record<string, string> = {
  "--mat-sys-surface": "#08090a",
  "--mat-sys-on-surface": "#ededef",
  "--mat-sys-outline": "#abc",
  "--app-diff-add-line": "#e6f6eb",
  "--app-diff-add-text": "#d6f1df",
  "--app-diff-remove-line": "#feebec",
  "--app-diff-remove-text": "#ffdbdc",
  "--app-editor-none": TRANSPARENT,
  "--dsw-syntax-keyword": "#569cd6",
  "--dsw-syntax-string": "#ce9178",
  "--dsw-syntax-number": "#b5cea8",
  "--dsw-syntax-comment": "#608b4e",
  "--dsw-syntax-type": "#3dc9b0",
  "--dsw-syntax-function": "#ffb95c",
  "--dsw-syntax-variable": "#74b0df",
  "--dsw-syntax-constant": "#569cd6",
  "--dsw-syntax-tag": "#569cd6",
  "--dsw-syntax-attribute": "#9cdcfe",
  "--dsw-syntax-operator": "#909090",
  "--dsw-syntax-punctuation": "#dcdcdc",
  "--dsw-syntax-meta": "#cc6666",
  "--dsw-syntax-deleted": "#ffb4ab",
  "--dsw-syntax-inserted": "#7fd68f",
};
const token = (name: string): string => tokens[name] ?? "#123456";

describe("diffThemeColors", () => {
  for (const light of [true, false]) {
    describe(light ? "light" : "dark", () => {
      const colors = diffThemeColors(token);

      it("has no word borders, no diagonal hatch and no line highlight", () => {
        expect(colors["diffEditor.insertedTextBorder"]).toBe(TRANSPARENT);
        expect(colors["diffEditor.removedTextBorder"]).toBe(TRANSPARENT);
        expect(colors["diffEditor.diagonalFill"]).toBe(TRANSPARENT);
        expect(colors["editor.lineHighlightBackground"]).toBe(TRANSPARENT);
        expect(colors["editor.lineHighlightBorder"]).toBe(TRANSPARENT);
      });

      it("gives changed words a stronger fill than changed lines", () => {
        expect(colors["diffEditor.insertedTextBackground"]).not.toBe(
          colors["diffEditor.insertedLineBackground"],
        );
        expect(colors["diffEditor.removedTextBackground"]).not.toBe(
          colors["diffEditor.removedLineBackground"],
        );
      });

      it("takes surfaces and text from the app tokens", () => {
        expect(colors["editor.background"]).toBe("#08090a");
        expect(colors["editor.foreground"]).toBe("#ededef");
      });
    });
  }

  it("reads the diff fills from the app tokens", () => {
    expect(diffThemeColors(token)).toMatchObject({
      "diffEditor.insertedLineBackground": "#e6f6eb",
      "diffEditor.removedLineBackground": "#feebec",
      "diffEditor.insertedTextBackground": "#d6f1df",
      "diffEditor.removedTextBackground": "#ffdbdc",
    });
  });
});

describe("diffThemeRules", () => {
  it("derives every Monaco token rule from --dsw-syntax-* without leading #", () => {
    const rules = diffThemeRules(token);
    expect(rules[0]).toEqual({
      token: "",
      foreground: "ededef",
      background: "08090a",
    });
    for (const [scope, cssVar] of SYNTAX_TOKEN_MAP) {
      const expected = tokens[cssVar]?.replace(/^#/, "");
      expect(rules).toContainEqual({ token: scope, foreground: expected });
    }
  });

  it("omits syntax rules when a CSS token is empty", () => {
    const rules = diffThemeRules(() => "");
    expect(rules).toEqual([
      { token: "" },
      { token: "emphasis", fontStyle: "italic" },
      { token: "strong", fontStyle: "bold" },
    ]);
  });
});

describe("ensureTheme", () => {
  afterEach(() => {
    document.documentElement.classList.remove("light");
  });

  it("defines zendiff once per Monaco instance and tracks html.light", async () => {
    const defineTheme = vi.fn();
    const setTheme = vi.fn();
    const fakeMonaco = {
      editor: { defineTheme, setTheme },
    } as unknown as typeof Monaco;

    ensureTheme(fakeMonaco);
    ensureTheme(fakeMonaco);
    expect(defineTheme).toHaveBeenCalledTimes(1);
    expect(defineTheme).toHaveBeenLastCalledWith(
      "zendiff",
      expect.objectContaining({ base: "vs-dark", inherit: false }),
    );
    expect(setTheme).toHaveBeenLastCalledWith("zendiff");

    document.documentElement.classList.add("light");
    await Promise.resolve();
    expect(defineTheme).toHaveBeenCalledTimes(2);
    expect(defineTheme).toHaveBeenLastCalledWith(
      "zendiff",
      expect.objectContaining({ base: "vs", inherit: false }),
    );
  });
});
