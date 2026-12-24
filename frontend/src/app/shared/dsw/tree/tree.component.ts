// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { NgTemplateOutlet } from "@angular/common";
import {
  CdkDrag,
  type CdkDragEnd,
  type CdkDragMove,
} from "@angular/cdk/drag-drop";
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  booleanAttribute,
  computed,
  contentChild,
  inject,
  input,
  model,
  output,
  signal,
} from "@angular/core";
import { Tree, TreeItem, TreeItemGroup } from "@angular/aria/tree";
import { IconComponent } from "../icon/icon.component";

/** One node of a `dsw-tree`; `id` is the selected value, `label` the typeahead text and default row text. */
export interface DswTreeNode {
  readonly id: string;
  readonly label: string;
  readonly children?: readonly DswTreeNode[];
  readonly disabled?: boolean;
}

/** The template context of the row slots: `$implicit` and `node` are the node being rendered. */
export interface DswTreeRowContext {
  readonly $implicit: DswTreeNode;
  readonly node: DswTreeNode;
}

/** Where a moved node lands relative to its target: next to it (`before`, `after`) or as its child (`inside`). */
export enum DswTreeDropPosition {
  Before = "before",
  After = "after",
  Inside = "inside",
}

/** The `moved` event of a reorderable `dsw-tree`: the app applies it to its data; the tree never changes `nodes`. */
export interface DswTreeMove {
  readonly node: DswTreeNode;
  readonly target: DswTreeNode;
  readonly position: DswTreeDropPosition;
}

/** A node prepared for rendering: its expandable, expanded and indent state. */
interface DswTreeViewNode {
  readonly id: string;
  readonly label: string;
  readonly disabled: boolean;
  readonly children: readonly DswTreeViewNode[];
  readonly hasChildren: boolean;
  readonly expanded: boolean;
  readonly indent: string;
  readonly groupId: string;
  readonly draggable: boolean;
  readonly source: DswTreeNode;
}

let nextTreeId = 0;

/** True when the key came from an open overlay (dialog or menu): Escape belongs to it. */
function inOverlay(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(".cdk-overlay-container, [role='dialog'], [role='menu']") !==
      null
  );
}

/** The row body template: `<ng-template dswTreeRow let-node>…</ng-template>`. */
@Directive({ selector: "ng-template[dswTreeRow]" })
export class DswTreeRowDirective {
  readonly templateRef = inject<TemplateRef<DswTreeRowContext>>(TemplateRef);
}

/** The leading drag-handle slot, for an element carrying CDK's `cdkDragHandle`: `<ng-template dswTreeDragHandle let-node>`. */
@Directive({ selector: "ng-template[dswTreeDragHandle]" })
export class DswTreeDragHandleDirective {
  readonly templateRef = inject<TemplateRef<DswTreeRowContext>>(TemplateRef);
}

/**
 * The trailing row menu slot, for a kit or CDK menu trigger: `<ng-template dswTreeMenu let-node>`. As in
 * `dswTreeRowEnd`, its clicks, pointer presses and keys stay inside the slot.
 */
@Directive({ selector: "ng-template[dswTreeMenu]" })
export class DswTreeMenuDirective {
  readonly templateRef = inject<TemplateRef<DswTreeRowContext>>(TemplateRef);
}

/**
 * The trailing actions slot: `<ng-template dswTreeRowEnd let-node>` holds buttons or a menu trigger. Its clicks, pointer
 * presses and keys stay inside the slot (they do not select, expand or move the tree's focus); Escape returns focus to
 * the row's treeitem.
 */
@Directive({ selector: "ng-template[dswTreeRowEnd]" })
export class DswTreeRowEndDirective {
  readonly templateRef = inject<TemplateRef<DswTreeRowContext>>(TemplateRef);
}

/**
 * Tree on Angular Aria Tree (kit.md "Catalogue"): expand/collapse (click a parent or ArrowRight/ArrowLeft), roving focus
 * (one tab stop; arrows, Home/End, typeahead over `label`), single selection (`selected` model, two-way), disabled
 * nodes and row slots for the row body, a leading drag handle and a trailing menu. Row height is the control model's
 * `--dsw-tree-row-height` (default `--dsw-row-dense`); each level indents by
 * `--dsw-space-group`. `<ng-template dswTreeRowEnd let-node>` adds a trailing actions slot; clicks and keys in it or in
 * the menu slot do not reach the tree (see `DswTreeRowEndDirective`).
 *
 *     <dsw-tree [nodes]="nodes" [(selected)]="selected" [(expanded)]="expanded" [draggable]="true">
 *       <ng-template dswTreeRow let-node>…</ng-template>
 *       <ng-template dswTreeDragHandle let-node>
 *         <svg appIcon name="grip-vertical" cdkDragHandle></svg>
 *       </ng-template>
 *       <ng-template dswTreeMenu let-node>
 *         <button type="button" dswButton="quiet" size="xs" icon aria-label="Actions" [dswMenuTriggerFor]="menu">
 *           <svg appIcon name="ellipsis-vertical"></svg>
 *         </button>
 *         <ng-template #menu>…</ng-template>
 *       </ng-template>
 *     </dsw-tree>
 *
 * `draggable` puts CDK's public `cdkDrag` on each row (data = node); wrap the tree in a `cdkDropList` and handle
 * `cdkDropListDropped` in the app, using a `cdkDragHandle` in the slot to limit the grab area. `expanded` holds the
 * ids of open parent nodes. Import `DSW_TREE`.
 */
@Component({
  selector: "dsw-tree",
  host: { "(document:keydown.escape)": "onEscape($event)" },
  imports: [
    NgTemplateOutlet,
    Tree,
    TreeItem,
    TreeItemGroup,
    CdkDrag,
    IconComponent,
  ],
  template: `
    <ul
      ngTree
      #tree="ngTree"
      class="tree"
      [attr.aria-label]="ariaLabel() || null"
      [value]="treeValue()"
      (valueChange)="onTreeValueChange($event)"
    >
      <ng-container
        [ngTemplateOutlet]="rows"
        [ngTemplateOutletContext]="{ nodes: viewNodes(), parent: tree }"
      />
    </ul>
    <ng-template #rows let-nodes="nodes" let-parent="parent">
      @for (node of nodes; track node.id) {
        <li
          ngTreeItem
          #item="ngTreeItem"
          cdkDrag
          class="item"
          [class.dragging]="dragging() === node.id"
          [attr.data-drop]="dropById()[node.id] ?? null"
          (keydown)="onItemKeydown($event, node.id)"
          (cdkDragStarted)="onDragStarted(node.id)"
          (cdkDragMoved)="onDragMoved($event, node.id)"
          (cdkDragEnded)="onDragEnded($event, node.id)"
          [parent]="parent"
          [value]="node.id"
          [attr.data-id]="node.id"
          [attr.aria-controls]="node.hasChildren ? node.groupId : null"
          [label]="node.label"
          [disabled]="node.disabled"
          [expanded]="node.expanded"
          (expandedChange)="onExpandedChange(node.id, $event)"
          [cdkDragData]="node"
          [cdkDragDisabled]="
            !(draggable() || reorderable()) ||
            (reorderable() && (node.disabled || !node.draggable))
          "
          [style.--_tree-level]="node.indent"
        >
          <div class="row">
            <span class="chevron" aria-hidden="true">
              @if (node.hasChildren) {
                <svg
                  appIcon
                  name="chevron-right"
                  class="chevron-icon"
                  [class.expanded]="node.expanded"
                ></svg>
              }
            </span>
            <div class="main">
              <div class="content">
                @if (rowTemplate(); as row) {
                  <ng-container
                    [ngTemplateOutlet]="row.templateRef"
                    [ngTemplateOutletContext]="{ $implicit: node, node: node }"
                  />
                } @else {
                  <span class="label">{{ node.label }}</span>
                }
              </div>
              @if (dragHandleTemplate(); as handle) {
                <span
                  class="slot drag-slot"
                  [attr.data-reveal]="handleReveal()"
                >
                  <ng-container
                    [ngTemplateOutlet]="handle.templateRef"
                    [ngTemplateOutletContext]="{ $implicit: node, node: node }"
                  />
                </span>
              }
              @if (menuTemplate(); as menu) {
                <span
                  class="slot menu-slot"
                  role="presentation"
                  (click)="$event.stopPropagation()"
                  (pointerdown)="$event.stopPropagation()"
                  (keydown)="onActionsKeydown($event)"
                >
                  <ng-container
                    [ngTemplateOutlet]="menu.templateRef"
                    [ngTemplateOutletContext]="{ $implicit: node, node: node }"
                  />
                </span>
              }
              @if (rowEndTemplate(); as end) {
                <span
                  class="slot actions"
                  [attr.data-reveal]="rowEndReveal()"
                  role="presentation"
                  (click)="$event.stopPropagation()"
                  (pointerdown)="$event.stopPropagation()"
                  (keydown)="onActionsKeydown($event)"
                >
                  <ng-container
                    [ngTemplateOutlet]="end.templateRef"
                    [ngTemplateOutletContext]="{ $implicit: node, node: node }"
                  />
                </span>
              }
            </div>
          </div>
          @if (node.hasChildren) {
            <ul class="group" role="group" [id]="node.groupId">
              <ng-template
                ngTreeItemGroup
                [ownedBy]="item"
                #group="ngTreeItemGroup"
              >
                <ng-container
                  [ngTemplateOutlet]="rows"
                  [ngTemplateOutletContext]="{
                    nodes: node.children,
                    parent: group,
                  }"
                />
              </ng-template>
            </ul>
          }
        </li>
      }
    </ng-template>
  `,
  styleUrl: "./tree.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DswTreeComponent {
  /** Root nodes in order; children render recursively under their parent. */
  readonly nodes = input.required<readonly DswTreeNode[]>();
  /** Id of the selected node; two-way, empty when nothing is selected. */
  readonly selected = model<string | undefined>(undefined);
  /** Ids of expanded parent nodes; two-way, collapsed when a parent id is absent. */
  readonly expanded = model<readonly string[]>([]);
  /** Puts CDK `cdkDrag` on every row (data = the node) so an ancestor `cdkDropList` can reorder them. */
  readonly draggable = input(false, { transform: booleanAttribute });
  /**
   * Opt-in reordering: rows are draggable (limit the grab area with a `cdkDragHandle` in the `dswTreeDragHandle` slot),
   * a drop indicator shows before, after or inside the row under the pointer, and `moved` fires on drop. The keyboard
   * alternative on the focused row: Alt+ArrowUp or Alt+ArrowDown moves it before the previous or after the next
   * visible row, Alt+ArrowRight inside the previous sibling, Alt+ArrowLeft after its parent.
   */
  readonly reorderable = input(false, { transform: booleanAttribute });
  /**
   * Refuses moves: `(move) => boolean`. A refused target shows no indicator and emits nothing, by pointer or Alt+Arrow.
   * Escape during a pointer drag cancels it.
   */
  readonly canDrop = input<((move: DswTreeMove) => boolean) | undefined>(
    undefined,
  );
  /** Refuses dragging a node: `(node) => boolean`; refused rows start no pointer drag and no Alt+Arrow move. */
  readonly canDrag = input<((node: DswTreeNode) => boolean) | undefined>(
    undefined,
  );
  /**
   * When the `dswTreeRowEnd` slot shows: `always` (default), or `hover` (over the row's end while the row is hovered or
   * has focus within, before the row menu, taking no space; on devices without hover always shown, in the flow).
   */
  readonly rowEndReveal = input<"always" | "hover">("always");
  /** `hover` shows the drag handle only on hover or focus, first among the revealed actions; default `always`. */
  readonly handleReveal = input<"always" | "hover">("always");
  /** Fires on a drop or an Alt+Arrow move; the app owns the data and updates `nodes`. */
  readonly moved = output<DswTreeMove>();
  /** Accessible name of the tree. */
  readonly ariaLabel = input<string>();

  protected readonly rowTemplate = contentChild(DswTreeRowDirective);
  protected readonly dragHandleTemplate = contentChild(
    DswTreeDragHandleDirective,
  );
  protected readonly menuTemplate = contentChild(DswTreeMenuDirective);
  protected readonly rowEndTemplate = contentChild(DswTreeRowEndDirective);
  private cancelled = false;
  private readonly uid = `dsw-tree-${(nextTreeId += 1)}`;
  protected readonly dragging = signal<string | undefined>(undefined);
  private readonly drop = signal<
    { id: string; position: DswTreeDropPosition } | undefined
  >(undefined);
  protected readonly dropById = computed<Record<string, string>>(() => {
    const drop = this.drop();
    return drop ? { [drop.id]: drop.position } : {};
  });
  private readonly expandedIds = computed(() => new Set(this.expanded()));
  protected readonly treeValue = computed<string[]>(() => {
    const selected = this.selected();
    return selected === undefined ? [] : [selected];
  });
  protected readonly viewNodes = computed<readonly DswTreeViewNode[]>(() => {
    const expanded = this.expandedIds();
    const canDrag = this.canDrag();
    let seq = 0;
    const map = (
      nodes: readonly DswTreeNode[],
      level: number,
    ): readonly DswTreeViewNode[] =>
      nodes.map((node) => {
        const children = map(node.children ?? [], level + 1);
        return {
          id: node.id,
          label: node.label,
          disabled: node.disabled ?? false,
          children,
          hasChildren: children.length > 0,
          expanded: expanded.has(node.id),
          indent: String(level),
          draggable: canDrag?.(node) ?? true,
          groupId: `${this.uid}-group-${(seq += 1)}`,
          source: node,
        };
      });
    return map(this.nodes(), 0);
  });

  protected onExpandedChange(id: string, open: boolean): void {
    const next = new Set(this.expanded());
    if (open) next.add(id);
    else next.delete(id);
    this.expanded.set([...next]);
  }

  protected onDragStarted(id: string): void {
    this.cancelled = false;
    this.dragging.set(id);
  }

  protected onEscape(event: Event): void {
    if (event.defaultPrevented || inOverlay(event.target)) return;
    if (this.dragging() === undefined) return;
    this.cancelled = true;
    this.drop.set(undefined);
  }

  protected onDragMoved(event: CdkDragMove<unknown>, id: string): void {
    const { x, y } = event.pointerPosition;
    const hit = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>('[role="treeitem"]');
    const row = hit?.querySelector<HTMLElement>(":scope > .row");
    const targetId = hit?.getAttribute("data-id") ?? undefined;
    const dragged = event.source.element.nativeElement;
    if (!hit || !row || !targetId || hit === dragged || dragged.contains(hit)) {
      this.drop.set(undefined);
      return;
    }
    const target = this.find(targetId);
    if (!target || target.disabled || targetId === id) {
      this.drop.set(undefined);
      return;
    }
    const box = row.getBoundingClientRect();
    const ratio = box.height > 0 ? (y - box.top) / box.height : 0.5;
    const position: DswTreeDropPosition =
      ratio < 0.25
        ? DswTreeDropPosition.Before
        : ratio > 0.75
          ? DswTreeDropPosition.After
          : DswTreeDropPosition.Inside;
    const source = this.find(id);
    const canDrop = this.canDrop();
    if (
      this.cancelled ||
      (canDrop && source && !canDrop({ node: source, target, position }))
    ) {
      this.drop.set(undefined);
      return;
    }
    this.drop.set({ id: targetId, position });
  }

  protected onDragEnded(event: CdkDragEnd<unknown>, id: string): void {
    const drop = this.cancelled ? undefined : this.drop();
    this.cancelled = false;
    this.drop.set(undefined);
    this.dragging.set(undefined);
    event.source.reset();
    const node = this.find(id);
    const target = drop ? this.find(drop.id) : undefined;
    if (drop && node && target) {
      this.moved.emit({ node, target, position: drop.position });
    }
  }

  protected onItemKeydown(event: KeyboardEvent, id: string): void {
    if (
      !this.reorderable() ||
      !event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.target !== event.currentTarget
    ) {
      return;
    }
    const rows = this.visibleRows();
    const index = rows.findIndex((row) => row.node.id === id);
    const current = rows[index];
    if (!current || current.node.disabled || !current.node.draggable) return;
    let target: DswTreeViewNode | undefined;
    let position = DswTreeDropPosition.Before;
    if (event.key === "ArrowUp") {
      target = rows[index - 1]?.node;
    } else if (event.key === "ArrowDown") {
      position = DswTreeDropPosition.After;
      target = rows
        .slice(index + 1)
        .find((row) => row.depth <= current.depth)?.node;
    } else if (event.key === "ArrowRight") {
      position = DswTreeDropPosition.Inside;
      target = current.previous;
    } else if (event.key === "ArrowLeft") {
      position = DswTreeDropPosition.After;
      target = current.parent;
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (target && !target.disabled) {
      const move = {
        node: current.node.source,
        target: target.source,
        position,
      };
      if (this.canDrop()?.(move) ?? true) this.moved.emit(move);
    }
  }

  private find(id: string): DswTreeNode | undefined {
    return this.visibleRows().find((row) => row.node.id === id)?.node.source;
  }

  private readonly visibleRows = computed(() => {
    const out: {
      node: DswTreeViewNode;
      depth: number;
      parent: DswTreeViewNode | undefined;
      previous: DswTreeViewNode | undefined;
    }[] = [];
    const walk = (
      nodes: readonly DswTreeViewNode[],
      depth: number,
      parent?: DswTreeViewNode,
    ): void => {
      nodes.forEach((node, i) => {
        out.push({ node, depth, parent, previous: nodes[i - 1] });
        if (node.expanded) walk(node.children, depth + 1, node);
      });
    };
    walk(this.viewNodes(), 0);
    return out;
  });

  protected onActionsKeydown(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.key !== "Escape") return;
    const target = event.target;
    if (target instanceof Element) {
      target.closest<HTMLElement>('[role="treeitem"]')?.focus();
    }
  }

  protected onTreeValueChange(value: string[]): void {
    const next = value[0];
    if (next !== this.selected()) this.selected.set(next);
  }
}

export const DSW_TREE = [
  DswTreeComponent,
  DswTreeRowDirective,
  DswTreeDragHandleDirective,
  DswTreeMenuDirective,
  DswTreeRowEndDirective,
] as const;
