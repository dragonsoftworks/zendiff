import { TestBed } from "@angular/core/testing";
import { DiffEditorComponent } from "./diff-editor.component";

vi.mock("monaco-editor/editor/editor.api.js", () => {
  throw new Error("monaco failed to load");
});
vi.mock("monaco-editor/basic-languages/monaco.contribution.js", () => ({}));
vi.mock("monaco-editor/languages/features/json/register.js", () => ({}));

describe("DiffEditorComponent when Monaco fails to load", () => {
  it("shows the error alert instead of the editor", async () => {
    const fixture = TestBed.createComponent(DiffEditorComponent);
    fixture.componentRef.setInput("original", "a");
    fixture.componentRef.setInput("modified", "b");
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const error = fixture.nativeElement.querySelector('[role="alert"]');
    expect(error?.textContent).toContain("could not be loaded");
    expect(fixture.nativeElement.querySelector(".diff-editor")).toBeNull();
    fixture.destroy();
  });
});
