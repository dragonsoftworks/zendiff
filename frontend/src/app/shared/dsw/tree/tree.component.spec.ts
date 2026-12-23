// Copied from dsw-guidelines presets/angular @ v1.0.0-889-gb2e353b; do not edit, rerun bin/preset.
import { CdkDrag, CdkDragHandle } from "@angular/cdk/drag-drop";
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { ButtonDirective } from "../button/button";
import {
  DSW_TREE,
  DswTreeDropPosition,
  type DswTreeMove,
  type DswTreeNode,
} from "./tree.component";

const NODES: readonly DswTreeNode[] = [
  {
    id: "src",
    label: "src",
    children: [
      {
        id: "app",
        label: "app",
        children: [{ id: "main", label: "main.ts" }],
      },
      { id: "lib", label: "lib.ts" },
    ],
  },
  { id: "readme", label: "readme.md" },
  { id: "off", label: "disabled", disabled: true },
];

@Component({
  imports: [DSW_TREE, ButtonDirective, CdkDragHandle],
  template: `
    <dsw-tree
      [nodes]="nodes()"
      [(selected)]="selected"
      [(expanded)]="expanded"
      [draggable]="draggable()"
      [reorderable]="reorderable()"
      [rowEndReveal]="reveal()"
      [handleReveal]="handleReveal()"
      [canDrop]="canDrop()"
      [canDrag]="canDrag()"
      (moved)="moves.push($event)"
      [ariaLabel]="ariaLabel"
    >
      <ng-template dswTreeRow let-node>
        <span class="row-label">{{ node.label }}</span>
      </ng-template>
      <ng-template dswTreeDragHandle let-node>
        <span class="handle" cdkDragHandle>{{ handleLabel }}{{ node.id }}</span>
      </ng-template>
      <ng-template dswTreeMenu let-node>
        <button
          class="menu-trigger"
          type="button"
          dswButton="quiet"
          size="xs"
          [attr.aria-label]="actionLabel + ' ' + node.id"
        >
          {{ actionLabel }}
        </button>
      </ng-template>
      <ng-template dswTreeRowEnd let-node>
        <button class="end-action" type="button" (click)="ended.push(node.id)">
          {{ actionLabel }}
        </button>
      </ng-template>
    </dsw-tree>
  `,
})
class Host {
  readonly ended: string[] = [];
  readonly moves: DswTreeMove[] = [];
  readonly reorderable = signal(false);
  readonly reveal = signal<"always" | "hover">("always");
  readonly handleReveal = signal<"always" | "hover">("always");
  readonly canDrag = signal<((node: DswTreeNode) => boolean) | undefined>(
    undefined,
  );
  readonly canDrop = signal<((move: DswTreeMove) => boolean) | undefined>(
    undefined,
  );
  readonly ariaLabel = "Files";
  readonly handleLabel = "handle:";
  readonly actionLabel = "Actions";
  readonly nodes = signal<readonly DswTreeNode[]>(NODES);
  readonly selected = signal<string | undefined>(undefined);
  readonly expanded = signal<readonly string[]>([]);
  readonly draggable = signal(false);
}

@Component({
  imports: [DSW_TREE],
  template: `<dsw-tree [nodes]="nodes()" />`,
})
class DefaultHost {
  readonly nodes = signal<readonly DswTreeNode[]>(NODES);
}

function labelOf(item: HTMLElement): string {
  return item.querySelector(".row-label, .label")?.textContent?.trim() ?? "";
}

async function mount<T extends Host | DefaultHost>(component: new () => T) {
  const fixture = TestBed.createComponent(component);
  const el: unknown = fixture.nativeElement;
  if (!(el instanceof HTMLElement)) throw new Error("no host element");
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    TestBed.tick();
    fixture.detectChanges();
    await fixture.whenStable();
  };
  await settle();
  const tree = (): HTMLElement => {
    const found = el.querySelector('[role="tree"]');
    if (!(found instanceof HTMLElement)) throw new Error("no tree");
    return found;
  };
  const items = (): HTMLElement[] => [
    ...el.querySelectorAll<HTMLElement>('[role="treeitem"]'),
  ];
  const item = (label: string): HTMLElement => {
    const found = items().find((entry) => labelOf(entry) === label);
    if (!found) throw new Error(`no item ${label}`);
    return found;
  };
  const row = (label: string): HTMLElement => {
    const found = item(label).querySelector(".row");
    if (!(found instanceof HTMLElement)) throw new Error(`no row ${label}`);
    return found;
  };
  const clickRow = async (label: string): Promise<void> => {
    row(label).click();
    await settle();
  };
  const key = (target: HTMLElement, key: string): void => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
  };
  return {
    fixture,
    el,
    host: fixture.componentInstance,
    settle,
    tree,
    items,
    item,
    row,
    clickRow,
    key,
  };
}

function render() {
  return mount(Host);
}

function renderDefault() {
  return mount(DefaultHost);
}

describe("DswTree structure and slots", () => {
  it("renders a labelled tree of collapsed treeitems with levels, setsizes and positions", async () => {
    const { tree, items, el } = await render();
    expect(tree().getAttribute("aria-label")).toBe("Files");
    const list = items();
    expect(list.map(labelOf)).toEqual(["src", "readme.md", "disabled"]);
    expect(list.map((entry) => entry.getAttribute("aria-level"))).toEqual([
      "1",
      "1",
      "1",
    ]);
    expect(list.map((entry) => entry.getAttribute("aria-setsize"))).toEqual([
      "3",
      "3",
      "3",
    ]);
    expect(list.map((entry) => entry.getAttribute("aria-posinset"))).toEqual([
      "1",
      "2",
      "3",
    ]);
    expect(list[0]?.getAttribute("aria-expanded")).toBe("false");
    expect(list[1]?.hasAttribute("aria-expanded")).toBe(false);
    expect(list[2]?.getAttribute("aria-disabled")).toBe("true");
    expect(list[0]?.classList.contains("cdk-drag")).toBe(true);
    expect(list[0]?.classList.contains("cdk-drag-disabled")).toBe(true);
    expect(el.querySelectorAll(".handle").length).toBe(3);
    expect(el.querySelectorAll(".menu-trigger").length).toBe(3);
    expect(el.querySelectorAll(".row-label").length).toBe(3);
    expect(el.querySelector(".handle")?.textContent).toBe("handle:src");
    expect(el.querySelector(".menu-trigger")?.getAttribute("aria-label")).toBe(
      "Actions src",
    );
  });

  it("renders the default label when no row template is given", async () => {
    const { items, el } = await renderDefault();
    expect(items().map(labelOf)).toEqual(["src", "readme.md", "disabled"]);
    expect(el.querySelectorAll(".row-label").length).toBe(0);
  });
});

describe("DswTree aria-controls", () => {
  it("points a parent treeitem at its child group and leaves leaves without it", async () => {
    const ctx = await render();
    ctx.host.expanded.set(["src"]);
    await ctx.settle();
    const controls = ctx.item("src").getAttribute("aria-controls");
    expect(controls).toBeTruthy();
    const group = ctx.el.querySelector(`[id="${controls}"]`);
    expect(group?.getAttribute("role")).toBe("group");
    expect(ctx.item("src").contains(group)).toBe(true);
    expect(ctx.item("lib.ts").hasAttribute("aria-controls")).toBe(false);
    const ids = ctx.items().map((i) => i.getAttribute("aria-controls"));
    expect(new Set(ids.filter(Boolean)).size).toBe(ids.filter(Boolean).length);
  });
});

describe("DswTree expand and collapse", () => {
  it("expands a parent by click, rendering nested levels and updating expanded", async () => {
    const { host, items, item, clickRow } = await render();
    await clickRow("src");
    expect(host.expanded()).toEqual(["src"]);
    expect(host.selected()).toBe("src");
    expect(item("src").getAttribute("aria-expanded")).toBe("true");
    expect(items().map(labelOf)).toEqual([
      "src",
      "app",
      "lib.ts",
      "readme.md",
      "disabled",
    ]);
    expect(item("app").getAttribute("aria-level")).toBe("2");
    expect(item("app").getAttribute("aria-setsize")).toBe("2");
    expect(item("lib.ts").getAttribute("aria-posinset")).toBe("2");
    await clickRow("app");
    expect(host.expanded()).toEqual(["src", "app"]);
    expect(items().map(labelOf)).toContain("main.ts");
    expect(item("main.ts").getAttribute("aria-level")).toBe("3");
  });

  it("collapses with a second click and remembers nested expansion", async () => {
    const { host, items, item, clickRow } = await render();
    await clickRow("src");
    await clickRow("app");
    await clickRow("src");
    expect(item("src").getAttribute("aria-expanded")).toBe("false");
    expect(items().map(labelOf)).toEqual(["src", "readme.md", "disabled"]);
    await clickRow("src");
    expect(items().map(labelOf)).toContain("main.ts");
    expect([...host.expanded()].sort()).toEqual(["app", "src"]);
  });
});

describe("DswTree keyboard expand", () => {
  it("expands with ArrowRight and collapses with ArrowLeft on the active parent", async () => {
    const { host, item, key, settle } = await render();
    const src = item("src");
    src.focus();
    key(src, "ArrowRight");
    await settle();
    expect(host.expanded()).toEqual(["src"]);
    expect(item("src").getAttribute("aria-expanded")).toBe("true");
    expect(item("app")).not.toBeNull();
    key(item("src"), "ArrowLeft");
    await settle();
    expect(host.expanded()).toEqual([]);
    expect(item("src").getAttribute("aria-expanded")).toBe("false");
  });

  it("follows the expanded model set from outside", async () => {
    const { host, items, item, settle } = await render();
    host.expanded.set(["src"]);
    await settle();
    expect(item("src").getAttribute("aria-expanded")).toBe("true");
    expect(items().map(labelOf)).toEqual([
      "src",
      "app",
      "lib.ts",
      "readme.md",
      "disabled",
    ]);
    host.expanded.set([]);
    await settle();
    expect(items().map(labelOf)).toEqual(["src", "readme.md", "disabled"]);
  });
});

describe("DswTree focus and typeahead", () => {
  it("keeps one roving tab stop and moves focus with ArrowDown, Home and End", async () => {
    const { item, key, settle } = await render();
    const first = item("src");
    const second = item("readme.md");
    expect(first.getAttribute("tabindex")).toBe("0");
    expect(second.getAttribute("tabindex")).toBe("-1");
    first.focus();
    key(first, "ArrowDown");
    await settle();
    expect(document.activeElement).toBe(second);
    expect(second.getAttribute("tabindex")).toBe("0");
    expect(first.getAttribute("tabindex")).toBe("-1");
    key(second, "End");
    await settle();
    expect(document.activeElement).toBe(item("disabled"));
    key(item("disabled"), "Home");
    await settle();
    expect(document.activeElement).toBe(first);
    expect(first.getAttribute("tabindex")).toBe("0");
  });

  it("moves focus by typeahead over node labels", async () => {
    const { item, key, settle } = await render();
    const src = item("src");
    src.focus();
    key(src, "ArrowRight");
    await settle();
    key(src, "r");
    await settle();
    expect(document.activeElement).toBe(item("readme.md"));
    expect(item("readme.md").getAttribute("tabindex")).toBe("0");
  });
});

describe("DswTree selection", () => {
  it("selects on click, keeps selection with arrows, selects with Enter and skips disabled nodes", async () => {
    const { host, item, clickRow, key, settle } = await render();
    await clickRow("readme.md");
    expect(host.selected()).toBe("readme");
    expect(item("readme.md").getAttribute("aria-selected")).toBe("true");
    await clickRow("src");
    expect(host.selected()).toBe("src");
    expect(item("src").getAttribute("aria-expanded")).toBe("true");
    const src = item("src");
    src.focus();
    key(src, "ArrowDown");
    await settle();
    expect(document.activeElement).toBe(item("app"));
    expect(host.selected()).toBe("src");
    key(item("app"), "Enter");
    await settle();
    expect(host.selected()).toBe("app");
    expect(item("app").getAttribute("aria-selected")).toBe("true");
    key(item("app"), " ");
    await settle();
    expect(host.selected()).toBe("app");
    await clickRow("disabled");
    expect(host.selected()).toBe("app");
    expect(item("disabled").getAttribute("aria-selected")).not.toBe("true");
  });

  it("follows the selected model set from outside", async () => {
    const { host, item, settle } = await render();
    host.selected.set("readme");
    await settle();
    expect(item("readme.md").getAttribute("aria-selected")).toBe("true");
    expect(host.selected()).toBe("readme");
  });

  it("turns the CDK drag handle on and off with draggable", async () => {
    const { host, items, settle } = await render();
    host.draggable.set(true);
    await settle();
    expect(items()[0]?.classList.contains("cdk-drag")).toBe(true);
    expect(items()[0]?.classList.contains("cdk-drag-disabled")).toBe(false);
    host.draggable.set(false);
    await settle();
    expect(items()[0]?.classList.contains("cdk-drag-disabled")).toBe(true);
  });
});

describe("DswTree row end slot", () => {
  it("keeps clicks and keys of the slot away from selection, expansion and roving focus", async () => {
    const { host, item, items, settle, key } = await render();
    const button = item("src").querySelector<HTMLElement>(".end-action");
    if (!button) throw new Error("no end action");
    button.click();
    await settle();
    expect(host.ended).toEqual(["src"]);
    expect(host.selected()).toBeUndefined();
    expect(host.expanded()).toEqual([]);
    key(button, "ArrowDown");
    key(button, "Enter");
    await settle();
    expect(host.selected()).toBeUndefined();
    expect(host.expanded()).toEqual([]);
    expect(items().filter((i) => i.tabIndex === 0)).toHaveLength(1);
  });

  it("returns focus to the treeitem on Escape", async () => {
    const { item, settle, key } = await render();
    const button = item("readme.md").querySelector<HTMLElement>(".end-action");
    if (!button) throw new Error("no end action");
    button.focus();
    key(button, "Escape");
    await settle();
    expect(document.activeElement).toBe(item("readme.md"));
  });
});

async function dragOver(
  ctx: Awaited<ReturnType<typeof render>>,
  dragged: string,
  over: string,
  fraction: number,
  beforeEnd?: () => Promise<void>,
): Promise<void> {
  const { fixture, item, row, settle } = ctx;
  const debug = fixture.debugElement
    .queryAll(By.directive(CdkDrag))
    .find((d) => d.nativeElement === item(dragged));
  const drag = debug?.injector.get(CdkDrag);
  if (!debug || !drag) throw new Error("no drag");
  const rect = {
    top: 100,
    height: 30,
    bottom: 130,
    left: 0,
    right: 100,
    width: 100,
    x: 0,
    y: 100,
    toJSON: () => ({}),
  };
  const target = item(over);
  vi.spyOn(row(over), "getBoundingClientRect").mockReturnValue(rect);
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => row(over),
  });
  const base = {
    source: drag,
    distance: { x: 0, y: 0 },
    event: new MouseEvent("mousemove"),
  };
  debug.triggerEventHandler("cdkDragStarted", {
    source: drag,
    event: base.event,
  });
  debug.triggerEventHandler("cdkDragMoved", {
    ...base,
    pointerPosition: { x: 5, y: 100 + 30 * fraction },
    delta: { x: 0, y: 1 },
  });
  await settle();
  expect(target).toBeTruthy();
  await beforeEnd?.();
  debug.triggerEventHandler("cdkDragEnded", {
    ...base,
    dropPoint: { x: 5, y: 100 + 30 * fraction },
  });
  await settle();
}

describe("DswTree reordering", () => {
  it("emits before, after and inside by the pointer position and shows the indicator", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    await ctx.settle();
    await dragOver(ctx, "readme.md", "src", 0.1);
    await dragOver(ctx, "readme.md", "src", 0.9);
    await dragOver(ctx, "readme.md", "src", 0.5);
    expect(
      ctx.host.moves.map((m) => [m.node.id, m.target.id, m.position]),
    ).toEqual([
      ["readme", "src", "before"],
      ["readme", "src", "after"],
      ["readme", "src", "inside"],
    ]);
    expect(ctx.items().some((i) => i.hasAttribute("data-drop"))).toBe(false);
  });

  it("refuses a drop on the node itself or on a disabled node", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    await ctx.settle();
    await dragOver(ctx, "readme.md", "readme.md", 0.5);
    await dragOver(ctx, "readme.md", "disabled", 0.5);
    expect(ctx.host.moves).toEqual([]);
  });

  it("does not drag disabled nodes and does not reorder unless reorderable", async () => {
    const ctx = await render();
    expect(ctx.item("readme.md").classList.contains("cdk-drag-disabled")).toBe(
      true,
    );
    ctx.host.reorderable.set(true);
    await ctx.settle();
    expect(ctx.item("readme.md").classList.contains("cdk-drag-disabled")).toBe(
      false,
    );
    expect(ctx.item("disabled").classList.contains("cdk-drag-disabled")).toBe(
      true,
    );
  });
});

describe("DswTree canDrop", () => {
  it("shows no indicator and emits nothing for refused targets", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    ctx.host.canDrop.set((move) => move.target.id !== "src");
    await ctx.settle();
    await dragOver(ctx, "readme.md", "src", 0.5);
    expect(ctx.host.moves).toEqual([]);
    ctx.host.canDrop.set(
      (move) => move.position !== DswTreeDropPosition.Before,
    );
    await ctx.settle();
    await dragOver(ctx, "readme.md", "src", 0.1);
    await dragOver(ctx, "readme.md", "src", 0.9);
    expect(ctx.host.moves.map((m) => m.position)).toEqual(["after"]);
  });

  it("refuses Alt+Arrow moves", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    ctx.host.canDrop.set(() => false);
    await ctx.settle();
    ctx.item("readme.md").dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowUp",
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(ctx.host.moves).toEqual([]);
  });

  it("cancels a pointer drag on Escape: indicator cleared, nothing emitted", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    await ctx.settle();
    await dragOver(ctx, "readme.md", "src", 0.5, async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await ctx.settle();
      expect(ctx.items().some((i) => i.hasAttribute("data-drop"))).toBe(false);
    });
    expect(ctx.host.moves).toEqual([]);
  });
});

describe("DswTree rowEndReveal", () => {
  it("marks the slot only for hover and defaults to always", async () => {
    const ctx = await render();
    const slot = (): HTMLElement | null =>
      ctx.item("src").querySelector<HTMLElement>(".actions");
    expect(slot()?.getAttribute("data-reveal")).toBe("always");
    ctx.host.reveal.set("hover");
    await ctx.settle();
    expect(slot()?.getAttribute("data-reveal")).toBe("hover");
    expect(slot()?.querySelector(".end-action")).toBeTruthy();
  });
});

describe("DswTree handleReveal", () => {
  it("marks the drag-handle slot only for hover and defaults to always", async () => {
    const ctx = await render();
    const slot = (): HTMLElement | null =>
      ctx.item("src").querySelector<HTMLElement>(".drag-slot");
    expect(slot()?.getAttribute("data-reveal")).toBe("always");
    ctx.host.handleReveal.set("hover");
    await ctx.settle();
    expect(slot()?.getAttribute("data-reveal")).toBe("hover");
    expect(slot()?.querySelector(".handle")).toBeTruthy();
  });
});

describe("DswTree canDrag", () => {
  it("starts no pointer drag and no Alt+Arrow move for refused rows", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    ctx.host.canDrag.set((node) => node.id !== "readme");
    await ctx.settle();
    expect(ctx.item("readme.md").classList.contains("cdk-drag-disabled")).toBe(
      true,
    );
    expect(ctx.item("src").classList.contains("cdk-drag-disabled")).toBe(false);
    ctx.item("readme.md").dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowUp",
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(ctx.host.moves).toEqual([]);
  });
});

describe("DswTree keyboard reordering", () => {
  it("moves by Alt+Arrow on the focused row", async () => {
    const ctx = await render();
    const { host, item, settle, key } = ctx;
    key(item("readme.md"), "ArrowUp");
    expect(host.moves).toEqual([]);
    host.reorderable.set(true);
    await settle();
    const alt = (el: HTMLElement, k: string): void => {
      el.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: k,
          altKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    };
    alt(item("readme.md"), "ArrowUp");
    alt(item("readme.md"), "ArrowRight");
    alt(item("src"), "ArrowDown");
    const summary = (): unknown[] =>
      host.moves.map((m) => [m.node.id, m.target.id, m.position]);
    expect(summary()).toEqual([
      ["readme", "src", "before"],
      ["readme", "src", "inside"],
      ["src", "readme", "after"],
    ]);
    host.expanded.set(["src"]);
    await settle();
    alt(item("lib.ts"), "ArrowLeft");
    alt(item("lib.ts"), "ArrowRight");
    alt(item("app"), "ArrowLeft");
    expect(summary().slice(3)).toEqual([
      ["lib", "src", "after"],
      ["lib", "app", "inside"],
      ["app", "src", "after"],
    ]);
  });
});
