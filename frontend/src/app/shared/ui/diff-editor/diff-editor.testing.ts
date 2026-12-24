import { Component, signal, viewChild } from "@angular/core";
import type { Mock } from "vitest";
import type {
  DecorationCollection,
  DecorationEditor,
  HoverEvent,
  KeyPressEvent,
  PressEvent,
  SelectionEvent,
} from "./diff-editor-decorations";
import type { ViewportEditor } from "./diff-editor-view-zone-viewport";
import { DSW_BUTTON } from "../../../shared/dsw/button/button";
import { TestBed } from "@angular/core/testing";
import { DiffEditorComponent, DiffMode } from "./diff-editor.component";
import type {
  DiffDecoration,
  DiffLineClick,
  DiffLineSelection,
  DiffViewZone,
} from "./diff-editor.component";

export interface MockModel {
  value: string;
  language: string;
  getValue: () => string;
  setValue: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
}

interface MockZone {
  afterLineNumber: number;
  heightInPx?: number;
  suppressMouseDown?: boolean;
  domNode: HTMLElement;
}

export interface MockLineChange {
  originalStartLineNumber: number;
  originalEndLineNumber: number;
  modifiedStartLineNumber: number;
  modifiedEndLineNumber: number;
}

interface MockDecorationCollection extends DecorationCollection {
  items: unknown[];
}

interface HarnessState {
  zoneSeq: number;
  resizeCb: ((entries: ResizeObserverEntry[]) => void) | undefined;
  activeOriginal: MockModel | undefined;
  activeModified: MockModel | undefined;
  lineChanges: MockLineChange[];
  diffUpdateHandlers: (() => void)[];
}

export interface MockSideEditor {
  zones: Map<string, MockZone>;
  layoutCalls: string[];
  removedIds: string[];
  decorations: unknown[];
  collections: { items: unknown[] }[];
  handlers: {
    mouseMove: ((e: HoverEvent) => void)[];
    mouseLeave: ((e: unknown) => void)[];
    mouseDown: ((e: PressEvent) => void)[];
    selection: ((e: SelectionEvent) => void)[];
    keyDown: ((e: KeyPressEvent) => void)[];
    cursor: ((e: unknown) => void)[];
    layout: Parameters<ViewportEditor["onDidLayoutChange"]>[0][];
    scroll: Parameters<ViewportEditor["onDidScrollChange"]>[0][];
  };
  getLayoutInfo: ViewportEditor["getLayoutInfo"];
  getScrollLeft: ViewportEditor["getScrollLeft"];
  onDidLayoutChange: Mock<ViewportEditor["onDidLayoutChange"]>;
  onDidScrollChange: Mock<ViewportEditor["onDidScrollChange"]>;
  getPosition: ReturnType<typeof vi.fn>;
  getVisibleRanges: ReturnType<typeof vi.fn>;
  onDidChangeCursorPosition: ReturnType<typeof vi.fn>;
  disposables: ReturnType<typeof vi.fn>[];
  getModel: () => MockModel | undefined;
  changeViewZones: ReturnType<typeof vi.fn>;
  revealLineInCenter: ReturnType<typeof vi.fn>;
  createDecorationsCollection: Mock<
    DecorationEditor["createDecorationsCollection"]
  >;
  updateOptions: ReturnType<typeof vi.fn>;
  onMouseMove: Mock<DecorationEditor["onMouseMove"]>;
  onMouseLeave: Mock<DecorationEditor["onMouseLeave"]>;
  onMouseDown: Mock<DecorationEditor["onMouseDown"]>;
  onDidChangeCursorSelection: Mock<
    DecorationEditor["onDidChangeCursorSelection"]
  >;
  onKeyDown: Mock<DecorationEditor["onKeyDown"]>;
}

function makeAccessor(
  side: MockSideEditor,
  nextId: () => string,
): {
  addZone: (z: MockZone) => string;
  removeZone: (id: string) => void;
  layoutZone: (id: string) => void;
} {
  return {
    addZone: (z) => {
      const id = nextId();
      side.zones.set(id, z);
      return id;
    },
    removeZone: (id) => {
      side.zones.delete(id);
      side.removedIds.push(id);
    },
    layoutZone: (id) => {
      side.layoutCalls.push(id);
    },
  };
}

function makeCursorStub(onDidChangeCursorPosition: ReturnType<typeof vi.fn>) {
  return {
    onDidChangeCursorPosition,
    getPosition: vi.fn(() => ({ lineNumber: 1 })),
    getVisibleRanges: vi.fn(() => [{ startLineNumber: 1 }]),
  };
}

function emptyHandlers(): MockSideEditor["handlers"] {
  return {
    mouseMove: [],
    mouseLeave: [],
    mouseDown: [],
    selection: [],
    keyDown: [],
    cursor: [],
    layout: [],
    scroll: [],
  };
}

function makeViewportStub(
  onDidLayoutChange: MockSideEditor["onDidLayoutChange"],
  onDidScrollChange: MockSideEditor["onDidScrollChange"],
) {
  return {
    getLayoutInfo: () => ({ contentWidth: 600, verticalScrollbarWidth: 14 }),
    getScrollLeft: () => 0,
    onDidLayoutChange,
    onDidScrollChange,
  };
}

export function makeSideEditorStub(
  getModel: () => MockModel | undefined,
  onDispose: () => void,
  nextId: () => string,
): MockSideEditor {
  const handlers = emptyHandlers();
  const disposables: ReturnType<typeof vi.fn>[] = [];
  const reg = <T>(list: T[]) =>
    vi.fn((fn: T) => {
      list.push(fn);
      const dispose = vi.fn(onDispose);
      disposables.push(dispose);
      return { dispose };
    });

  const side: MockSideEditor = {
    zones: new Map<string, MockZone>(),
    layoutCalls: [],
    removedIds: [],
    decorations: [],
    collections: [],
    handlers,
    disposables,
    getModel,
    changeViewZones: vi.fn((cb: (a: ReturnType<typeof makeAccessor>) => void) =>
      cb(makeAccessor(side, nextId)),
    ),
    revealLineInCenter: vi.fn(),
    createDecorationsCollection: vi.fn(() => {
      const collection: MockDecorationCollection = {
        items: [],
        set: vi.fn((items: Parameters<DecorationCollection["set"]>[0]) => {
          collection.items = [...items];
          side.decorations = collection.items;
          return [];
        }),
        clear: vi.fn(() => {
          collection.items = [];
          side.decorations = [];
        }),
      };
      side.collections.push(collection);
      return collection;
    }),
    updateOptions: vi.fn(),
    onMouseMove: reg(handlers.mouseMove),
    onMouseLeave: reg(handlers.mouseLeave),
    onMouseDown: reg(handlers.mouseDown),
    onDidChangeCursorSelection: reg(handlers.selection),
    onKeyDown: reg(handlers.keyDown),
    ...makeViewportStub(reg(handlers.layout), reg(handlers.scroll)),
    ...makeCursorStub(reg(handlers.cursor)),
  };
  return side;
}

export type MonacoTestHarness = ReturnType<typeof createMonacoHarness>;

function makeResizeObserverClass(
  observed: Set<Element>,
  onDisconnect: () => void,
  onCreate: (cb: (entries: ResizeObserverEntry[]) => void) => void,
) {
  return class FakeResizeObserver implements ResizeObserver {
    constructor(cb: ResizeObserverCallback) {
      onCreate((entries) => cb(entries, this));
    }
    observe(el: Element): void {
      observed.add(el);
    }
    unobserve(el: Element): void {
      observed.delete(el);
    }
    disconnect(): void {
      observed.clear();
      onDisconnect();
    }
  };
}

function makeHarnessState() {
  const calls: string[] = [];
  const models: MockModel[] = [];
  const observedElements = new Set<Element>();
  const resizeObserverDisconnect = vi.fn();
  const goToDiff = vi.fn();
  const state: HarnessState = {
    zoneSeq: 0,
    resizeCb: undefined,
    activeOriginal: undefined,
    activeModified: undefined,
    lineChanges: [],
    diffUpdateHandlers: [],
  };
  const nextId = () => `z-${++state.zoneSeq}`;
  const noop = () => undefined;
  return {
    calls,
    models,
    observedElements,
    resizeObserverDisconnect,
    goToDiff,
    state,
    nextId,
    originalEditor: makeSideEditorStub(
      () => state.activeOriginal,
      noop,
      nextId,
    ),
    modifiedEditor: makeSideEditorStub(
      () => state.activeModified,
      noop,
      nextId,
    ),
  };
}

const TEST_LANGUAGES = [
  { id: "java", extensions: [".java"] },
  { id: "typescript", extensions: [".ts", ".mts"] },
  { id: "dts", extensions: [".d.ts"] },
  { id: "dockerfile", filenames: ["Dockerfile"] },
  { id: "xml", extensions: [".xml"] },
];

function buildHarnessFns(h: ReturnType<typeof makeHarnessState>) {
  const createModel = vi.fn((value: string, language = "plaintext") => {
    const model: MockModel = {
      value,
      language,
      getValue: () => model.value,
      setValue: vi.fn((v: string) => {
        model.value = v;
      }),
      dispose: vi.fn(() => h.calls.push(`model:${model.value}`)),
    };
    h.models.push(model);
    return model;
  });
  const setModel = vi.fn((p: { original: MockModel; modified: MockModel }) => {
    h.state.activeOriginal = p.original;
    h.state.activeModified = p.modified;
    h.calls.push(`setModel:${p.original.value}`);
  });
  const createDiffEditor = vi.fn(() => {
    const onDispose = () => h.calls.push("listener");
    h.originalEditor = makeSideEditorStub(
      () => h.state.activeOriginal,
      onDispose,
      h.nextId,
    );
    h.modifiedEditor = makeSideEditorStub(
      () => h.state.activeModified,
      onDispose,
      h.nextId,
    );
    h.state.diffUpdateHandlers = [];
    return {
      setModel,
      updateOptions: vi.fn(),
      getOriginalEditor: () => h.originalEditor,
      getModifiedEditor: () => h.modifiedEditor,
      getLineChanges: () => h.state.lineChanges,
      goToDiff: h.goToDiff,
      onDidUpdateDiff: vi.fn((fn: () => void) => {
        h.state.diffUpdateHandlers.push(fn);
        return { dispose: vi.fn(() => h.calls.push("diffListener")) };
      }),
      dispose: vi.fn(() => h.calls.push("editor")),
    };
  });
  const setModelLanguage = vi.fn((m: MockModel, l: string) => (m.language = l));
  const defineTheme = vi.fn();
  const setTheme = vi.fn();
  const getLanguages = vi.fn(() => TEST_LANGUAGES);
  return {
    createModel,
    setModel,
    createDiffEditor,
    setModelLanguage,
    defineTheme,
    setTheme,
    getLanguages,
  };
}

export function createMonacoHarness() {
  const h = makeHarnessState();
  const fns = buildHarnessFns(h);
  const FakeResizeObserver = makeResizeObserverClass(
    h.observedElements,
    h.resizeObserverDisconnect,
    (cb) => (h.state.resizeCb = cb),
  );
  const reset = () => {
    h.state.zoneSeq = 0;
    h.state.resizeCb = undefined;
    h.observedElements.clear();
    h.resizeObserverDisconnect.mockClear();
    h.calls.length = 0;
    h.models.length = 0;
    h.state.lineChanges = [];
    h.state.activeOriginal = undefined;
    h.state.activeModified = undefined;
    h.goToDiff.mockClear();
    Object.values(fns).forEach((fn) => fn.mockClear());
  };
  return {
    calls: h.calls,
    models: h.models,
    observedElements: h.observedElements,
    resizeObserverDisconnect: h.resizeObserverDisconnect,
    goToDiff: h.goToDiff,
    ...fns,
    FakeResizeObserver,
    getOriginalEditor: () => h.originalEditor,
    getModifiedEditor: () => h.modifiedEditor,
    triggerResize: (target: Element, height: number) => {
      const entry: ResizeObserverEntry = {
        target,
        contentRect: new DOMRect(0, 0, 0, height),
        borderBoxSize: [],
        contentBoxSize: [],
        devicePixelContentBoxSize: [],
      };
      h.state.resizeCb?.([entry]);
    },
    setLineChanges: (next: MockLineChange[]) => {
      h.state.lineChanges = next;
    },
    emitDiffUpdated: () => h.state.diffUpdateHandlers.forEach((fn) => fn()),
    reset,
  };
}

@Component({
  imports: [DiffEditorComponent, ...DSW_BUTTON],
  template: `
    <app-diff-editor
      [original]="original()"
      [modified]="modified()"
      [path]="path()"
      [mode]="mode()"
      [zones]="zones()"
      [decorations]="decorations()"
      (lineClicked)="clicked.push($event)"
      (lineRangeSelected)="selected.push($event)"
    >
      <ng-template let-zone>
        <div class="thread-card" [attr.data-id]="zone.id">
          <button dswButton type="button">{{ zone.id }}</button>
        </div>
      </ng-template>
    </app-diff-editor>
  `,
})
export class ZoneHostComponent {
  readonly original = signal("a\nb\n");
  readonly modified = signal("a\nc\n");
  readonly path = signal("src/Main.java");
  readonly mode = signal(DiffMode.Split);
  readonly zones = signal<readonly DiffViewZone[]>([]);
  readonly decorations = signal<readonly DiffDecoration[]>([]);
  readonly editor = viewChild.required(DiffEditorComponent);
  readonly clicked: DiffLineClick[] = [];
  readonly selected: DiffLineSelection[] = [];
}

export function createDiffFixture(
  original: string,
  modified: string,
  options?: {
    path?: string;
    mode?: DiffMode;
  },
) {
  const fixture = TestBed.createComponent(DiffEditorComponent);
  fixture.componentRef.setInput("original", original);
  fixture.componentRef.setInput("modified", modified);
  if (options?.path !== undefined) {
    fixture.componentRef.setInput("path", options.path);
  }
  if (options?.mode !== undefined) {
    fixture.componentRef.setInput("mode", options.mode);
  }
  fixture.detectChanges();
  return fixture;
}
