import { diffThemeColors } from "./diff-editor-theme";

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
        expect(colors["scrollbar.shadow"]).toBe(TRANSPARENT);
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
        expect(colors["scrollbarSlider.background"]).toBe("#aabbcc33");
      });
    });
  }

  it("reads the diff fills from the app tokens", () => {
    expect(diffThemeColors(token)).toMatchObject({
      "diffEditor.insertedLineBackground": "#e6f6eb",
      "diffEditor.removedLineBackground": "#feebec",
      "diffEditor.insertedTextBackground": "#00000000",
      "diffEditor.removedTextBackground": "#ffdbdc",
    });
  });
});
