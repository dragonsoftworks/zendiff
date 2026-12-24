// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import { Directionality } from "@angular/cdk/bidi";
import { CdkMenuItemCheckbox, CdkMenuTrigger } from "@angular/cdk/menu";
import { Toolbar, ToolbarWidget } from "@angular/aria/toolbar";
import { DOCUMENT } from "@angular/common";
import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  Injector,
  isDevMode,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { MatTooltipModule } from "@angular/material/tooltip";
import { ButtonDirective } from "../button/button";
import { IconComponent } from "../icon/icon.component";
import { DSW_MENU } from "../menu/menu.component";
import { DswPopoverTriggerDirective } from "../popover/popover.component";
import { DswToolbarGroupComponent } from "./toolbar-group.component";

/** One toolbar item folded into the More menu: its source item and element, label, icon, and disabled state. */
export interface DswToolbarFoldedItem {
  readonly source: DswToolbarItemDirective;
  readonly element: HTMLElement;
  readonly label: string;
  readonly icon: string;
  readonly disabled: boolean;
}

/**
 * A toolbar item on Angular Aria's toolbar widget: `<button type="button" dswToolbarItem dswButton="quiet" icon …>`.
 * Roving tabindex, arrows, Home/End and group navigation come from Angular Aria; the toolbar handles overflow.
 */
@Directive({
  selector: "[dswToolbarItem]",
  hostDirectives: [{ directive: ToolbarWidget, inputs: ["id"] }],
  host: { class: "dsw-toolbar-item" },
})
export class DswToolbarItemDirective {
  /** The element that receives focus (Angular Aria's toolbar widget host). */
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** What else the element is, which decides its row in the More menu: a toggle, a menu trigger, a popover trigger. */
  readonly button = inject(ButtonDirective, { self: true, optional: true });
  readonly menu = inject(CdkMenuTrigger, { self: true, optional: true });
  readonly popover = inject(DswPopoverTriggerDirective, {
    self: true,
    optional: true,
  });
}

/**
 * The kit toolbar on Angular Aria Toolbar: roving tabindex, arrow keys and Home/End; groups (`dsw-toolbar-group`) with
 * hairline dividers; a required `aria-label`; children without a `size` take the container's
 * (`data-dsw-size`), else md. Items that do not fit fold, in order, into a trailing More menu (the kit dense menu on CDK): a `pressed` button as a checked item, a
 * `dswMenuTriggerFor` as a submenu, a `dswPopoverTrigger` as an item whose popover opens at More. A ResizeObserver
 * reflows on width changes, and focus moves to More when the focused item folds.
 *
 *     <dsw-toolbar aria-label="Editor">
 *       <dsw-toolbar-group>
 *         <button type="button" dswToolbarItem dswButton="quiet" icon aria-label="Undo">
 *           <svg appIcon name="undo"></svg>
 *         </button>
 *       </dsw-toolbar-group>
 *     </dsw-toolbar>
 */
@Component({
  selector: "dsw-toolbar",
  imports: [
    ButtonDirective,
    CdkMenuItemCheckbox,
    DSW_MENU,
    DswToolbarItemDirective,
    IconComponent,
    MatTooltipModule,
  ],
  hostDirectives: [Toolbar],
  host: {
    class: "dsw-toolbar",
  },
  template: `
    <ng-content />
    @if (hasOverflow()) {
      <button
        #more
        class="more dsw-toolbar-more"
        dswToolbarItem
        dswButton="quiet"
        icon
        type="button"
        i18n-aria-label="@@dsw.toolbar.more"
        aria-label="More"
        matTooltip="More"
        i18n-matTooltip="@@dsw.toolbar.moreTooltip"
        [dswMenuTriggerFor]="moreMenu"
      >
        <svg appIcon name="ellipsis-vertical"></svg>
      </button>
    }
    <div class="end"><ng-content select="[dswToolbarEnd]" /></div>
    <ng-template #moreMenu>
      <dsw-menu>
        @for (item of folded(); track item.element) {
          @let pressed = item.source.button?.pressed() ?? null;
          @if (item.source.menu && !item.disabled) {
            <button
              dswMenuItem
              type="button"
              [icon]="item.icon"
              [dswMenuTriggerFor]="item.source.menu.menuTemplateRef"
              [dswMenuTriggerData]="item.source.menu.menuData"
              (dswMenuOpened)="item.source.menu.opened.emit()"
              (dswMenuClosed)="item.source.menu.closed.emit()"
            >
              {{ item.label }}
            </button>
          } @else if (pressed !== null) {
            <button
              cdkMenuItemCheckbox
              dswMenuItem
              type="button"
              [cdkMenuItemChecked]="pressed"
              [cdkMenuItemDisabled]="item.disabled"
              (cdkMenuItemTriggered)="activate(item)"
            >
              {{ item.label }}
            </button>
          } @else {
            <button
              dswMenuItem
              type="button"
              [icon]="item.icon"
              [attr.aria-haspopup]="item.source.popover ? 'dialog' : null"
              [cdkMenuItemDisabled]="item.disabled"
              (cdkMenuItemTriggered)="activate(item)"
            >
              {{ item.label }}
            </button>
          }
        }
      </dsw-menu>
    </ng-template>
  `,
  styleUrl: "./toolbar.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DswToolbarComponent {
  private readonly el =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly direction = inject(Directionality).valueSignal;
  private readonly items = contentChildren(DswToolbarItemDirective, {
    descendants: true,
  });
  private readonly groups = contentChildren(DswToolbarGroupComponent, {
    descendants: true,
  });
  private readonly icons = contentChildren(IconComponent, {
    descendants: true,
  });
  private readonly moreButton =
    viewChild<ElementRef<HTMLButtonElement>>("more");
  private observer: ResizeObserver | undefined;

  /** Items currently folded into the trailing More menu, in toolbar order. */
  protected readonly folded = signal<readonly DswToolbarFoldedItem[]>([]);
  /** True while at least one item is folded, so the More button is shown. */
  protected readonly hasOverflow = computed(() => this.folded().length > 0);

  constructor() {
    if (isDevMode()) {
      afterNextRender(() => {
        if (
          !this.el.hasAttribute("aria-label") &&
          !this.el.hasAttribute("aria-labelledby")
        ) {
          throw new Error(
            'dsw-toolbar needs an aria-label (kit.md "Controls")',
          );
        }
      });
    }
    afterRenderEffect(() => {
      // Re-run layout when projected items or groups change; DOM reads are untracked.
      this.items();
      this.groups();
      untracked(() => this.layout());
    });
    afterNextRender(() => {
      if (typeof ResizeObserver === "undefined") return;
      this.observer = new ResizeObserver(() => this.layout());
      this.observer.observe(this.el);
      this.layout();
    });
    this.destroyRef.onDestroy(() => this.observer?.disconnect());
    // Capture phase: skip the folded items between the last visible item and More on the arrow keys.
    this.el.addEventListener("keydown", (event) => this.onKeydown(event), true);
  }

  /** Runs the folded item's original button/action. */
  protected activate(item: DswToolbarFoldedItem): void {
    if (item.disabled) return;
    if (item.element.matches("a[href]")) {
      item.element.click();
      return;
    }
    item.element.dispatchEvent(
      new MouseEvent("click", { bubbles: false, cancelable: true }),
    );
  }

  private layout(): void {
    const sources = new Map(this.items().map((item) => [item.element, item]));
    const itemEls = this.ordered(
      [...sources.keys()].filter((el) => !this.isFixed(el)),
    );
    const endWidth = this.endWidth();
    const groupEls = this.ordered(this.groups().map((group) => group.element));
    this.resetVisibility(itemEls, groupEls);
    const available = Math.max(0, this.width(this.el) - endWidth);
    if (available <= 0 || itemEls.length === 0) {
      this.setFolded([]);
      return;
    }
    const widths = itemEls.map((el) => this.width(el));
    const groups = this.groupLayout(itemEls, groupEls);
    const visibleCount = this.visibleCount(widths, groups, available);
    const folded = this.foldedItems(itemEls.slice(visibleCount), sources);
    const visibleItems = itemEls.slice(0, visibleCount);
    const focused = this.document.activeElement;
    const focusedMore = this.moreButton()?.nativeElement === focused;
    const focusedItem = itemEls.findIndex(
      (el) => el === focused || el.contains(focused),
    );
    this.applyVisibility(itemEls, groupEls, visibleItems);
    this.setFolded(folded);
    if (focusedItem >= visibleCount && folded.length > 0) {
      this.focusAfterRender(() => this.moreButton()?.nativeElement.focus());
    } else if (focusedMore && folded.length === 0) {
      const lastVisible = visibleItems[visibleItems.length - 1] ?? null;
      this.focusAfterRender(() => lastVisible?.focus());
    }
  }

  private resetVisibility(
    itemEls: readonly HTMLElement[],
    groupEls: readonly HTMLElement[],
  ): void {
    for (const el of itemEls) el.style.display = "";
    for (const el of groupEls) {
      el.style.display = "";
      el.classList.remove("dsw-toolbar-group-divided");
    }
  }

  private groupLayout(
    itemEls: readonly HTMLElement[],
    groupEls: readonly HTMLElement[],
  ): { itemGroup: (number | null)[]; hostGap: number; groupGap: number } {
    const groupIndex = new Map<HTMLElement, number>(
      groupEls.map((el, index) => [el, index]),
    );
    const itemGroup = itemEls.map((el) => {
      const group = el.closest<HTMLElement>("dsw-toolbar-group");
      return group ? (groupIndex.get(group) ?? null) : null;
    });
    return {
      itemGroup,
      hostGap: this.gap(this.el, "--dsw-space-group", 16),
      groupGap: this.gap(groupEls[0] ?? this.el, "--dsw-space-label", 8),
    };
  }

  private visibleCount(
    widths: readonly number[],
    groups: {
      itemGroup: (number | null)[];
      hostGap: number;
      groupGap: number;
    },
    available: number,
  ): number {
    const measure = (count: number): { width: number; entities: number } => {
      let width = 0;
      let entities = 0;
      const seen = new Map<number, number>();
      for (let index = 0; index < count; index++) {
        width += widths[index] ?? 0;
        const group = groups.itemGroup[index] ?? null;
        if (group === null) {
          entities++;
          continue;
        }
        const previous = seen.get(group) ?? 0;
        seen.set(group, previous + 1);
        if (previous === 0) entities++;
        else width += groups.groupGap;
      }
      if (entities > 1) width += groups.hostGap * (entities - 1);
      return { width, entities };
    };
    const all = measure(widths.length);
    if (all.width <= available) return widths.length;
    const moreWidth = this.moreWidth();
    let visible = 0;
    for (let count = 1; count < widths.length; count++) {
      const prefix = measure(count);
      const withMore =
        prefix.width + (prefix.entities > 0 ? groups.hostGap : 0) + moreWidth;
      if (withMore <= available) visible = count;
    }
    return visible;
  }

  private foldedItems(
    itemEls: readonly HTMLElement[],
    sources: ReadonlyMap<HTMLElement, DswToolbarItemDirective>,
  ): DswToolbarFoldedItem[] {
    const svgEls = [...this.el.querySelectorAll("svg[appIcon]")].filter(
      (svg) => svg.closest(".dsw-toolbar-more") === null,
    );
    const iconNames = this.icons().map((icon) => icon.name());
    return itemEls.flatMap((element) => {
      const source = sources.get(element);
      if (!source) return [];
      const svg = element.querySelector("svg[appIcon]");
      const svgIndex = svg ? svgEls.indexOf(svg) : -1;
      return {
        source,
        element,
        label: this.label(element),
        icon: svgIndex >= 0 ? (iconNames[svgIndex] ?? "") : "",
        disabled: this.isDisabled(element),
      };
    });
  }

  private applyVisibility(
    itemEls: readonly HTMLElement[],
    groupEls: readonly HTMLElement[],
    visibleItems: readonly HTMLElement[],
  ): void {
    const visibleGroups = new Set<HTMLElement>();
    const entityGroups = new Map<HTMLElement, number>();
    let entities = 0;
    let previousGroup: HTMLElement | null = null;
    for (const item of visibleItems) {
      const group = item.closest<HTMLElement>("dsw-toolbar-group");
      if (group) {
        visibleGroups.add(group);
        if (group !== previousGroup) {
          entities++;
          entityGroups.set(group, entities);
        }
      } else {
        entities++;
      }
      previousGroup = group;
    }
    for (const group of groupEls) {
      if (!visibleGroups.has(group)) group.style.display = "none";
      const entity = entityGroups.get(group);
      if (entity !== undefined && entity > 1) {
        group.classList.add("dsw-toolbar-group-divided");
      }
    }
    for (const el of itemEls) {
      if (!visibleItems.includes(el)) el.style.display = "none";
    }
  }

  private setFolded(folded: readonly DswToolbarFoldedItem[]): void {
    if (this.sameFolded(this.folded(), folded)) return;
    this.folded.set(folded);
    const hidden = new Set(folded.map((item) => item.source));
    for (const item of this.items()) {
      if (!item.popover) continue;
      item.popover.anchor = hidden.has(item)
        ? () => this.moreButton()?.nativeElement ?? null
        : () => null;
    }
  }

  private sameFolded(
    current: readonly DswToolbarFoldedItem[],
    next: readonly (DswToolbarFoldedItem | undefined)[],
  ): boolean {
    if (current.length !== next.length) return false;
    for (const [index, item] of current.entries()) {
      const right = next[index];
      if (
        !right ||
        item.element !== right.element ||
        item.label !== right.label ||
        item.icon !== right.icon ||
        item.disabled !== right.disabled
      ) {
        return false;
      }
    }
    return true;
  }

  private onKeydown(event: KeyboardEvent): void {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const current = target.closest<HTMLElement>("[dswToolbarItem]");
    if (!current || !this.el.contains(current)) return;
    const more = this.moreButton()?.nativeElement ?? null;
    const visible = this.ordered(
      this.items().map((item) => item.element),
    ).filter((el) => el.style.display !== "none" && !this.isFixed(el));
    const fixed = this.ordered(this.items().map((item) => item.element)).filter(
      (el) => this.isFixed(el),
    );
    if (
      more &&
      current === fixed[0] &&
      event.key === prevKey(this.direction())
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      more.focus();
      return;
    }
    if (visible.length === 0) return;
    const nextKey = nextArrow(this.direction());
    if (current === more) {
      if (event.key === prevKey(this.direction())) {
        event.preventDefault();
        event.stopImmediatePropagation();
        visible[visible.length - 1]?.focus();
      }
      return;
    }
    if (
      this.folded().length > 0 &&
      current === visible[visible.length - 1] &&
      event.key === nextKey
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      more?.focus();
    }
  }

  /** True for an item in the fixed trailing slot (`dswToolbarEnd`): it never folds into More. */
  private isFixed(el: HTMLElement): boolean {
    return el.closest("[dswToolbarEnd]") !== null;
  }

  /** Width of the fixed trailing slot plus the gap before it (0 when empty). */
  private endWidth(): number {
    const ends = [...this.el.querySelectorAll<HTMLElement>("[dswToolbarEnd]")];
    if (ends.length === 0) return 0;
    let width = 0;
    for (const end of ends) width += this.width(end);
    return width + this.gap(this.el, "--dsw-space-group", 16) * ends.length;
  }

  private focusAfterRender(focus: () => void): void {
    afterNextRender(() => focus(), { injector: this.injector });
  }

  private moreWidth(): number {
    const el = this.moreButton()?.nativeElement;
    const measured = el ? this.width(el) : 0;
    if (measured > 0) return measured;
    return this.tokenLength("--dsw-control-size", 32);
  }

  private gap(el: HTMLElement, token: string, fallback: number): number {
    const style = getComputedStyle(el);
    const value = style.columnGap || style.gap;
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
    return this.tokenLength(token, fallback);
  }

  private tokenLength(token: string, fallback: number): number {
    const raw = getComputedStyle(this.el).getPropertyValue(token).trim();
    const match = /^(-?\d*\.?\d+)(rem|px|em)?$/.exec(raw);
    if (!match) return fallback;
    const number = Number(match[1]);
    return match[2] === "rem" || match[2] === "em" ? number * 16 : number;
  }

  private width(el: HTMLElement): number {
    const rect = el.getBoundingClientRect();
    const width = rect.width || el.offsetWidth;
    return Number.isFinite(width) ? width : 0;
  }

  private ordered(elements: readonly HTMLElement[]): HTMLElement[] {
    return [...elements].sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING ? 1 : -1,
    );
  }

  private label(el: HTMLElement): string {
    const aria = el.getAttribute("aria-label")?.trim();
    if (aria) return aria;
    return el.textContent.trim().replace(/\s+/g, " ");
  }

  private isDisabled(el: HTMLElement): boolean {
    return (
      el.getAttribute("aria-disabled") === "true" ||
      el.hasAttribute("disabled") ||
      (el instanceof HTMLButtonElement && el.disabled)
    );
  }
}

function nextArrow(direction: string): string {
  return direction === "rtl" ? "ArrowLeft" : "ArrowRight";
}

function prevKey(direction: string): string {
  return direction === "rtl" ? "ArrowRight" : "ArrowLeft";
}

export const DSW_TOOLBAR = [
  DswToolbarComponent,
  DswToolbarGroupComponent,
  DswToolbarItemDirective,
] as const;
