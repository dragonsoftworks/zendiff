// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Directionality } from "@angular/cdk/bidi";
import { Component, signal, type Provider } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import {
  DSW_SPLIT_PANE,
  DSW_SPLIT_PANE_STORE,
  DswSplitPaneOrientation,
  type DswSplitPaneStore,
} from "./split-pane.component";
import { element } from "../../util/dom.testing";

@Component({
  imports: [DSW_SPLIT_PANE],
  template: `
    <dsw-split-pane
      ariaLabel="Resize"
      i18n-ariaLabel="@@dsw.split-pane.spec.resize"
      [(size)]="size"
      [defaultSize]="280"
      [minStart]="200"
      [minEnd]="100"
      [step]="20"
      [orientation]="orientation()"
      [storeKey]="storeKey()"
    >
      <div dswPaneStart class="a" i18n="@@dsw.split-pane.spec.start">A</div>
      <div dswPaneEnd class="b" i18n="@@dsw.split-pane.spec.end">B</div>
    </dsw-split-pane>
  `,
})
class Host {
  readonly size = signal<number | undefined>(undefined);
  readonly orientation = signal<`${DswSplitPaneOrientation}`>(
    DswSplitPaneOrientation.Horizontal,
  );
  readonly storeKey = signal<string | undefined>(undefined);
}

class MemoryStore implements DswSplitPaneStore {
  readonly values = new Map<string, number>();
  readonly writes: [string, number][] = [];
  read(key: string): number | undefined {
    return this.values.get(key);
  }
  write(key: string, size: number): void {
    this.values.set(key, size);
    this.writes.push([key, size]);
  }
}

/** Reports a fixed host size (the divider reports 1 px) through a stubbed ResizeObserver. */
function stubLayout(total: number): void {
  class FakeObserver {
    private readonly callback: () => void;
    constructor(callback: () => void) {
      this.callback = callback;
    }
    observe(): void {
      queueMicrotask(this.callback);
    }
    disconnect(): void {}
  }
  vi.stubGlobal("ResizeObserver", FakeObserver);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const divider = this.classList.contains("divider");
      const size = divider ? 1 : total;
      return {
        width: size,
        height: size,
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        right: size,
        bottom: size,
        toJSON: () => ({}),
      };
    },
  );
}

async function render(
  options: {
    total?: number;
    store?: MemoryStore;
    key?: string;
    size?: number;
    rtl?: boolean;
  } = {},
): Promise<{
  el: HTMLElement;
  host: Host;
  divider: HTMLElement;
  stable: () => Promise<void>;
}> {
  if (options.total !== undefined) stubLayout(options.total);
  const providers: Provider[] =
    options.store === undefined
      ? []
      : [{ provide: DSW_SPLIT_PANE_STORE, useValue: options.store }];
  if (options.rtl)
    providers.push({
      provide: Directionality,
      useValue: { value: "rtl", valueSignal: signal("rtl") },
    });
  TestBed.configureTestingModule({ providers });
  const fixture = TestBed.createComponent(Host);
  if (options.key !== undefined)
    fixture.componentInstance.storeKey.set(options.key);
  if (options.size !== undefined)
    fixture.componentInstance.size.set(options.size);
  await fixture.whenStable();
  const el = element(fixture.nativeElement);
  const divider = el.querySelector<HTMLElement>("[role='separator']");
  if (divider === null) throw new Error("no divider");
  return {
    el,
    host: fixture.componentInstance,
    divider,
    stable: () => fixture.whenStable(),
  };
}

function key(el: HTMLElement, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  el.dispatchEvent(event);
  return event;
}

function pointer(
  el: HTMLElement,
  type: string,
  init: {
    clientX?: number;
    clientY?: number;
    pointerId?: number;
    button?: number;
  },
): void {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: init.button ?? 0,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  });
  Object.defineProperty(event, "pointerId", { value: init.pointerId ?? 1 });
  el.dispatchEvent(event);
}

const now = (el: HTMLElement): string | null =>
  el.getAttribute("aria-valuenow");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("DswSplitPaneComponent", () => {
  it("projects both panes and exposes the separator semantics", async () => {
    const { el, divider } = await render({ total: 800 });
    expect(el.querySelector(".start .a")?.textContent).toBe("A");
    expect(el.querySelector(".end .b")?.textContent).toBe("B");
    expect(divider.getAttribute("aria-orientation")).toBe("vertical");
    expect(divider.getAttribute("aria-label")).toBe("Resize");
    expect(divider.getAttribute("tabindex")).toBe("0");
    expect(now(divider)).toBe("280");
    expect(divider.getAttribute("aria-valuemin")).toBe("200");
    expect(divider.getAttribute("aria-valuemax")).toBe("699");
    expect(divider.getAttribute("aria-controls")).toBe(
      el.querySelector(".start")?.id,
    );
    expect(el.querySelector<HTMLElement>(".start")?.style.flexBasis).toBe(
      "280px",
    );
  });

  it("omits aria-valuemax while the host is unmeasured", async () => {
    const { divider } = await render();
    expect(divider.hasAttribute("aria-valuemax")).toBe(false);
  });
});

describe("DswSplitPaneComponent keyboard", () => {
  it("moves with arrows, Shift+arrow, Home and End within the bounds", async () => {
    const { divider, host, stable } = await render({ total: 800 });
    expect(key(divider, { key: "ArrowRight" }).defaultPrevented).toBe(true);
    await stable();
    expect(now(divider)).toBe("300");
    expect(host.size()).toBe(300);
    key(divider, { key: "ArrowLeft", shiftKey: true });
    await stable();
    expect(now(divider)).toBe("220");
    key(divider, { key: "Home" });
    await stable();
    expect(now(divider)).toBe("200");
    key(divider, { key: "ArrowLeft" });
    await stable();
    expect(now(divider)).toBe("200");
    key(divider, { key: "End" });
    await stable();
    expect(now(divider)).toBe("699");
    key(divider, { key: "ArrowRight" });
    await stable();
    expect(now(divider)).toBe("699");
  });

  it("ignores other keys and the cross-axis arrows", async () => {
    const { divider } = await render({ total: 800 });
    expect(key(divider, { key: "a" }).defaultPrevented).toBe(false);
    expect(key(divider, { key: "ArrowDown" }).defaultPrevented).toBe(false);
    expect(now(divider)).toBe("280");
  });
});

describe("DswSplitPaneComponent pointer", () => {
  it("drags with pointer events and commits on release", async () => {
    const { divider, host, stable } = await render({ total: 800 });
    pointer(divider, "pointerdown", { clientX: 280 });
    pointer(divider, "pointermove", { clientX: 330 });
    await stable();
    expect(now(divider)).toBe("330");
    expect(divider.classList.contains("dragging")).toBe(true);
    expect(host.size()).toBeUndefined();
    pointer(divider, "pointermove", { clientX: 5000 });
    await stable();
    expect(now(divider)).toBe("699");
    pointer(divider, "pointermove", { clientX: -5000 });
    await stable();
    expect(now(divider)).toBe("200");
    pointer(divider, "pointerup", { clientX: 330 });
    await stable();
    expect(divider.classList.contains("dragging")).toBe(false);
    expect(host.size()).toBe(200);
  });

  it("ignores other buttons, other pointers and a cancelled drag", async () => {
    const { divider, host, stable } = await render({ total: 800 });
    pointer(divider, "pointerdown", { clientX: 280, button: 2 });
    pointer(divider, "pointermove", { clientX: 330 });
    await stable();
    expect(now(divider)).toBe("280");
    pointer(divider, "pointerdown", { clientX: 280, pointerId: 1 });
    pointer(divider, "pointerdown", { clientX: 0, pointerId: 2 });
    pointer(divider, "pointermove", { clientX: 330, pointerId: 2 });
    pointer(divider, "pointerup", { clientX: 330, pointerId: 2 });
    await stable();
    expect(divider.classList.contains("dragging")).toBe(true);
    pointer(divider, "pointercancel", {});
    await stable();
    expect(divider.classList.contains("dragging")).toBe(false);
    expect(now(divider)).toBe("280");
    expect(host.size()).toBeUndefined();
  });

  it("resets to the default size on double click", async () => {
    const { divider, host, stable } = await render({ total: 800 });
    host.size.set(450);
    await stable();
    expect(now(divider)).toBe("450");
    divider.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    await stable();
    expect(host.size()).toBe(280);
    expect(now(divider)).toBe("280");
  });
});

describe("DswSplitPaneComponent orientation and bounds", () => {
  it("stacks the panes with a horizontal divider driven by Up/Down and clientY", async () => {
    const { el, divider, host, stable } = await render({ total: 600 });
    host.orientation.set(DswSplitPaneOrientation.Vertical);
    await stable();
    expect(divider.getAttribute("aria-orientation")).toBe("horizontal");
    expect(
      el
        .querySelector("dsw-split-pane")
        ?.classList.contains("dsw-split-pane-vertical"),
    ).toBe(true);
    expect(divider.getAttribute("aria-valuemax")).toBe("499");
    expect(key(divider, { key: "ArrowDown" }).defaultPrevented).toBe(true);
    await stable();
    expect(now(divider)).toBe("300");
    expect(key(divider, { key: "ArrowRight" }).defaultPrevented).toBe(false);
    key(divider, { key: "ArrowUp" });
    await stable();
    expect(now(divider)).toBe("280");
    pointer(divider, "pointerdown", { clientY: 280, clientX: 0 });
    pointer(divider, "pointermove", { clientY: 380, clientX: 900 });
    pointer(divider, "pointerup", { clientY: 380 });
    await stable();
    expect(host.size()).toBe(380);
  });

  it("clamps a saved size that no longer fits", async () => {
    const { divider, host, stable } = await render({ total: 800 });
    host.size.set(5000);
    await stable();
    expect(now(divider)).toBe("699");
    host.size.set(10);
    await stable();
    expect(now(divider)).toBe("200");
  });
});

describe("DswSplitPaneComponent persistence", () => {
  it("starts from the stored size", async () => {
    const store = new MemoryStore();
    store.values.set("files", 340);
    const { divider } = await render({ total: 800, store, key: "files" });
    expect(now(divider)).toBe("340");
  });

  it("writes committed changes, not drag moves, and the reset", async () => {
    const store = new MemoryStore();
    const { divider, stable } = await render({
      total: 800,
      store,
      key: "files",
    });
    key(divider, { key: "ArrowRight" });
    await stable();
    pointer(divider, "pointerdown", { clientX: 300 });
    pointer(divider, "pointermove", { clientX: 400 });
    await stable();
    expect(store.writes).toEqual([["files", 300]]);
    pointer(divider, "pointerup", { clientX: 400 });
    divider.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    await stable();
    expect(store.writes).toEqual([
      ["files", 300],
      ["files", 400],
      ["files", 280],
    ]);
  });

  it("writes nothing without a key and works without a store", async () => {
    const store = new MemoryStore();
    const keyless = await render({ total: 800, store });
    key(keyless.divider, { key: "ArrowRight" });
    await keyless.stable();
    expect(store.writes).toEqual([]);
    TestBed.resetTestingModule();
    const bare = await render({ total: 800, key: "files" });
    key(bare.divider, { key: "ArrowRight" });
    await bare.stable();
    expect(now(bare.divider)).toBe("300");
  });

  it("keeps an explicit size over the stored one", async () => {
    const store = new MemoryStore();
    store.values.set("files", 340);
    const { divider } = await render({ store, key: "files", size: 250 });
    expect(now(divider)).toBe("250");
  });
});

describe("DswSplitPaneComponent right to left", () => {
  it("grows the start pane, on the right, with ArrowLeft and a drag to the left", async () => {
    const { divider, host, stable } = await render({ total: 800, rtl: true });
    key(divider, { key: "ArrowLeft" });
    await stable();
    expect(now(divider)).toBe("300");
    key(divider, { key: "ArrowRight" });
    await stable();
    expect(now(divider)).toBe("280");
    pointer(divider, "pointerdown", { clientX: 500 });
    pointer(divider, "pointermove", { clientX: 450 });
    pointer(divider, "pointerup", { clientX: 450 });
    await stable();
    expect(host.size()).toBe(330);
  });

  it("keeps up and down when the panes are stacked", async () => {
    const { divider, host, stable } = await render({ total: 800, rtl: true });
    host.orientation.set(DswSplitPaneOrientation.Vertical);
    await stable();
    key(divider, { key: "ArrowDown" });
    pointer(divider, "pointerdown", { clientY: 300 });
    pointer(divider, "pointermove", { clientY: 350 });
    pointer(divider, "pointerup", { clientY: 350 });
    await stable();
    expect(host.size()).toBe(350);
  });
});

describe("DswSplitPaneComponent divider sizes", () => {
  it("leaves the line to the app and widens the grab area to a touch target", async () => {
    await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\s+/g, "");
    expect(css).not.toContain("--dsw-split-pane-line:");
    expect(css).toMatch(
      /@media\(pointer:coarse\)\{[^{]*\{--_split-pane-hit:max\(var\(--dsw-split-pane-hit\),var\(--dsw-target\)\)/,
    );
  });
});
