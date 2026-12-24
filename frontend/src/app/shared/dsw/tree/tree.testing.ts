// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
// Shared harness for the DswTree specs: hosts, mount and a drag helper.
import { CdkDrag, CdkDragHandle } from "@angular/cdk/drag-drop";
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { ButtonDirective } from "../button/button";
import { DSW_TREE, type DswTreeMove, type DswTreeNode } from "./tree.component";

export const NODES: readonly DswTreeNode[] = [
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
          (click)="used.push(node.id)"
        >
          {{ actionLabel }}
        </button>
      </ng-template>
      <ng-template dswTreeRowEnd let-node>
        <button
          dswButton
          class="end-action"
          type="button"
          (click)="used.push(node.id)"
        >
          {{ actionLabel }}
        </button>
      </ng-template>
    </dsw-tree>
  `,
})
export class Host {
  readonly used: string[] = [];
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
export class DefaultHost {
  readonly nodes = signal<readonly DswTreeNode[]>(NODES);
}

export function labelOf(item: HTMLElement): string {
  return item.querySelector(".row-label, .label")?.textContent?.trim() ?? "";
}

export async function mount<T extends Host | DefaultHost>(
  component: new () => T,
) {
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

export function render() {
  return mount(Host);
}

export function renderDefault() {
  return mount(DefaultHost);
}

export async function dragOver(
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
