import { vi } from "vitest";
import { signal } from "@angular/core";
import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { of } from "rxjs";
import { provideRouter } from "@angular/router";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { DiffEditorComponent } from "../../../shared/ui/diff-editor/diff-editor.component";
import { MonacoLoader } from "../../../shared/ui/diff-editor/monaco-loader";
import { switcherStub } from "../data/review.testing";
import {
  apiStub,
  binary,
  lineThread,
  change,
  provideApi,
  reviewResponse,
} from "../data/review-page.testing";
import { ReviewPageFacade } from "../data/review-page.facade";
import { EntryKind } from "../data/review-ui.facade";
import { ReviewPage } from "./review.page";

async function settle(fixture: ComponentFixture<ReviewPage>): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
  }
}

async function setup() {
  const api = apiStub(
    reviewResponse({
      files: [change("a.ts"), change("b.bin"), change("c.ts")],
      threads: [lineThread("t1", "a.ts", 1, "r2")],
    }),
  );
  const text = api.reviewContent.getMockImplementation();
  api.reviewContent.mockImplementation((...args) =>
    args[2] === "b.bin" ? of(binary()) : (text?.(...args) ?? of(binary())),
  );
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      // Monaco never loads: the editor mounts but never paints.
      {
        provide: MonacoLoader,
        useValue: { load: () => new Promise(() => undefined) },
      },
      provideApi(api),
      {
        provide: ConnectionSwitcher,
        useValue: { ...switcherStub(), providers: signal([]) },
      },
    ],
  });
  const fixture = TestBed.createComponent(ReviewPage);
  fixture.componentRef.setInput("repositoryId", "r1");
  fixture.componentRef.setInput("id", "42");
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await settle(fixture);
  const facade = fixture.debugElement.injector.get(ReviewPageFacade);
  return { fixture, facade };
}

const editorOf = (
  fixture: ComponentFixture<ReviewPage>,
): DiffEditorComponent | undefined =>
  fixture.debugElement.query(By.directive(DiffEditorComponent))
    ?.componentInstance;

/** Selects an entry and lets it settle. */
async function open(
  fixture: ComponentFixture<ReviewPage>,
  facade: ReviewPageFacade,
  entry: Parameters<ReviewPageFacade["select"]>[0],
): Promise<void> {
  const selected = facade.select(entry);
  await settle(fixture);
  await selected;
}

describe("ReviewPage diff editor lifetime", () => {
  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("shows the skeleton while the editor is not painted", async () => {
    const { fixture, facade } = await setup();
    await open(fixture, facade, { kind: EntryKind.File, path: "a.ts" });
    const el: HTMLElement = fixture.nativeElement;
    expect(editorOf(fixture)?.painted()).toBe(false);
    const skeleton = el.querySelector(".diff-body > dsw-document-skeleton");
    expect(skeleton?.classList.contains("cover")).toBe(true);
    expect(skeleton?.getAttribute("aria-busy")).toBe("true");
    expect(skeleton?.getAttribute("aria-label")).toBe("Loading file");
    expect(skeleton?.querySelectorAll(".code-column").length).toBe(2);
    expect(
      el.querySelector("app-diff-editor")?.classList.contains("diff-hidden"),
    ).toBe(true);
  });

  it("keeps the same editor across Overview and back to a file", async () => {
    const { fixture, facade } = await setup();
    await open(fixture, facade, { kind: EntryKind.File, path: "a.ts" });
    const editor = editorOf(fixture);
    expect(editor).toBeDefined();
    await open(fixture, facade, { kind: EntryKind.Overview });
    expect(editorOf(fixture)).toBe(editor);
    await open(fixture, facade, { kind: EntryKind.File, path: "c.ts" });
    expect(editorOf(fixture)).toBe(editor);
  });

  it("keeps the same editor across a placeholder file", async () => {
    const { fixture, facade } = await setup();
    await open(fixture, facade, { kind: EntryKind.File, path: "a.ts" });
    const editor = editorOf(fixture);
    await open(fixture, facade, { kind: EntryKind.File, path: "b.bin" });
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector("app-file-placeholder")).not.toBeNull();
    expect(editorOf(fixture)).toBe(editor);
    await open(fixture, facade, { kind: EntryKind.File, path: "c.ts" });
    expect(editorOf(fixture)).toBe(editor);
  });

  it("keeps the hidden editor's comment zones while a placeholder shows", async () => {
    const { fixture, facade } = await setup();
    await open(fixture, facade, { kind: EntryKind.File, path: "a.ts" });
    expect(editorOf(fixture)?.zones().length).toBe(1);
    await open(fixture, facade, { kind: EntryKind.File, path: "b.bin" });
    expect(editorOf(fixture)?.zones().length).toBe(1);
  });
});
