// Monaco's editor.main.css embeds its codicon font as a data: URL, which the desktop CSP
// refuses. The same-origin codicon.ttf face in styles.scss replaces it, so the embedded
// @font-face is cut out and the rest is written to src/generated/monaco.css (git-ignored).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const source = "node_modules/monaco-editor/min/vs/editor/editor.main.css";
const target = "src/generated/monaco.css";
const css = readFileSync(source, "utf8");
const stripped = css.replace(/@font-face\{[^}]*url\(data:[^}]*\}/g, "");
if (stripped === css) {
  throw new Error("no data: @font-face found in " + source);
}
mkdirSync("src/generated", { recursive: true });
writeFileSync(target, stripped);
