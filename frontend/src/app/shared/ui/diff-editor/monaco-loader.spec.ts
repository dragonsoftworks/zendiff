import { TestBed } from "@angular/core/testing";
import { MonacoLoader } from "./monaco-loader";

vi.mock("monaco-editor/editor/editor.api.js", () => ({ marker: "monaco" }));
vi.mock("monaco-editor/basic-languages/monaco.contribution.js", () => ({}));

describe("MonacoLoader", () => {
  it("imports Monaco once and hands every caller the same load", async () => {
    const loader = TestBed.inject(MonacoLoader);
    const first = loader.load();
    expect(loader.load()).toBe(first);
    expect(await first).toMatchObject({ marker: "monaco" });
  });
});
