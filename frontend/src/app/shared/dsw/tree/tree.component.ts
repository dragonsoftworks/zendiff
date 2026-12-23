// Copied from dsw-guidelines presets/angular @ v1.0.0-831-geea5b47; do not edit, rerun bin/preset.
import { NgTemplateOutlet } from "@angular/common";
import { CdkDrag } from "@angular/cdk/drag-drop";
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

/** A node prepared for rendering: its expandable, expanded and indent state. */
interface DswTreeViewNode {
  readonly id: string;
  readonly label: string;
  readonly disabled: boolean;
  readonly children: readonly DswTreeViewNode[];
  readonly hasChildren: boolean;
  readonly expanded: boolean;
  readonly indent: string;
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

/** The trailing row menu slot, for a kit or CDK menu trigger: `<ng-template dswTreeMenu let-node>`. */
@Directive({ selector: "ng-template[dswTreeMenu]" })
export class DswTreeMenuDirective {
  readonly templateRef = inject<TemplateRef<DswTreeRowContext>>(TemplateRef);
}

/**
 * Tree on Angular Aria Tree (kit.md "Tree"): expand/collapse (click a parent or ArrowRight/ArrowLeft), roving focus
 * (one tab stop; arrows, Home/End, typeahead over `label`), single selection (`selected` model, two-way), disabled
 * nodes and row slots for the row body, a leading drag handle and a trailing menu. Row height is the control model's
 * `--dsw-tree-row-height` (default `--dsw-control-row`, 30px like Zendiff's file row); each level indents by
 * `--dsw-tree-indent`.
 *
 *     <dsw-tree [nodes]="nodes" [(selected)]="selected" [(expanded)]="expanded" [draggable]="true">
 *       <ng-template dswTreeRow let-node>…</ng-template>
 *       <ng-template dswTreeDragHandle let-node>
 *         <svg appIcon name="grip-vertical" cdkDragHandle></svg>
 *       </ng-template>
 *       <ng-template dswTreeMenu let-node>
 *         <button dswButton="quiet" size="xs" icon aria-label="Actions" [dswMenuTriggerFor]="menu">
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
          [parent]="parent"
          [value]="node.id"
          [label]="node.label"
          [disabled]="node.disabled"
          [expanded]="node.expanded"
          (expandedChange)="onExpandedChange(node.id, $event)"
          [cdkDragData]="node"
          [cdkDragDisabled]="!draggable()"
          [style.--dsw-tree-level]="node.indent"
        >
          <div class="row">
            <span class="indent" aria-hidden="true"></span>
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
              <span class="slot">
                <ng-container
                  [ngTemplateOutlet]="handle.templateRef"
                  [ngTemplateOutletContext]="{ $implicit: node, node: node }"
                />
              </span>
            }
            @if (menuTemplate(); as menu) {
              <span class="slot">
                <ng-container
                  [ngTemplateOutlet]="menu.templateRef"
                  [ngTemplateOutletContext]="{ $implicit: node, node: node }"
                />
              </span>
            }
          </div>
          @if (node.hasChildren) {
            <ul class="group" role="group">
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
  /** Accessible name of the tree. */
  readonly ariaLabel = input<string>();

  protected readonly rowTemplate = contentChild(DswTreeRowDirective);
  protected readonly dragHandleTemplate = contentChild(
    DswTreeDragHandleDirective,
  );
  protected readonly menuTemplate = contentChild(DswTreeMenuDirective);
  private readonly expandedIds = computed(() => new Set(this.expanded()));
  protected readonly treeValue = computed<string[]>(() => {
    const selected = this.selected();
    return selected === undefined ? [] : [selected];
  });
  protected readonly viewNodes = computed<readonly DswTreeViewNode[]>(() => {
    const expanded = this.expandedIds();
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
] as const;
