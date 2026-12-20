import { Component, signal, viewChild } from "@angular/core";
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

export interface MockZone {
  afterLineNumber: number;
  heightInPx?: number;
  domNode: HTMLElement;
}

export interface MockLineChange {
  originalStartLineNumber: number;
  originalEndLineNumber: number;
  modifiedStartLineNumber: number;
  modifiedEndLineNumber: number;
}

export interface MockSideEditor {
  zones: Map<string, MockZone>;
  layoutCalls: string[];
  removedIds: string[];
  decorations: unknown[];
  collections: { items: unknown[] }[];
  handlers: {
    mouseMove: ((e: unknown) => void)[];
    mouseLeave: ((e: unknown) => void)[];
    mouseDown: ((e: unknown) => void)[];
    selection: ((e: unknown) => void)[];
    keyDown: ((e: unknown) => void)[];
    cursor: ((e: unknown) => void)[];
  };
  getPosition: ReturnType<typeof vi.fn>;
  getVisibleRanges: ReturnType<typeof vi.fn>;
  onDidChangeCursorPosition: ReturnType<typeof vi.fn>;
  disposables: ReturnType<typeof vi.fn>[];
  getModel: () => MockModel | undefined;
  changeViewZones: ReturnType<typeof vi.fn>;
  revealLineInCenter: ReturnType<typeof vi.fn>;
  createDecorationsCollection: ReturnType<typeof vi.fn>;
  updateOptions: ReturnType<typeof vi.fn>;
  onMouseMove: ReturnType<typeof vi.fn>;
  onMouseLeave: ReturnType<typeof vi.fn>;
  onMouseDown: ReturnType<typeof vi.fn>;
  onDidChangeCursorSelection: ReturnType<typeof vi.fn>;
  onKeyDown: ReturnType<typeof vi.fn>;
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

export function makeSideEditorStub(
  getModel: () => MockModel | undefined,
  onDispose: () => void,
  nextId: () => string,
): MockSideEditor {
  const handlers: MockSideEditor["handlers"] = {
    mouseMove: [],
    mouseLeave: [],
    mouseDown: [],
    selection: [],
    keyDown: [],
    cursor: [],
  };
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
      const collection = {
        items: [] as unknown[],
        set: vi.fn((items: unknown[]) => {
          collection.items = items;
          side.decorations = items;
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
  return class FakeResizeObserver {
    constructor(cb: (entries: ResizeObserverEntry[]) => void) {
      onCreate(cb);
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
  } as unknown as new (
    cb: (entries: ResizeObserverEntry[]) => void,
  ) => ResizeObserver;
}

function makeHarnessState() {
  const calls: string[] = [];
  const models: MockModel[] = [];
  const observedElements = new Set<Element>();
  const resizeObserverDisconnect = vi.fn();
  const goToDiff = vi.fn();
  const state = {
    zoneSeq: 0,
    resizeCb: undefined as
      | ((entries: ResizeObserverEntry[]) => void)
      | undefined,
    activeOriginal: undefined as MockModel | undefined,
    activeModified: undefined as MockModel | undefined,
    lineChanges: [] as MockLineChange[],
    diffUpdateHandlers: [] as (() => void)[],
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
    triggerResize: (target: Element, height: number) =>
      h.state.resizeCb?.([
        {
          target,
          contentRect: { height } as DOMRectReadOnly,
        } as ResizeObserverEntry,
      ]),
    setLineChanges: (next: MockLineChange[]) => {
      h.state.lineChanges = next;
    },
    emitDiffUpdated: () => h.state.diffUpdateHandlers.forEach((fn) => fn()),
    reset,
  };
}

@Component({
  imports: [DiffEditorComponent],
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
          <button type="button">{{ zone.id }}</button>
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
    language?: string;
    mode?: DiffMode;
    readOnly?: boolean;
    maxCacheEntries?: number;
  },
) {
  const fixture = TestBed.createComponent(DiffEditorComponent);
  fixture.componentRef.setInput("original", original);
  fixture.componentRef.setInput("modified", modified);
  if (options?.path !== undefined) {
    fixture.componentRef.setInput("path", options.path);
  }
  if (options?.language !== undefined) {
    fixture.componentRef.setInput("language", options.language);
  }
  if (options?.mode !== undefined) {
    fixture.componentRef.setInput("mode", options.mode);
  }
  if (options?.readOnly !== undefined) {
    fixture.componentRef.setInput("readOnly", options.readOnly);
  }
  if (options?.maxCacheEntries !== undefined) {
    fixture.componentRef.setInput("maxCacheEntries", options.maxCacheEntries);
  }
  fixture.detectChanges();
  return fixture;
}
