// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-251-g2c05d727; rerun bin/preset.
import {
  CDK_MENU,
  CdkMenu,
  CdkMenuItem,
  CdkMenuItemSelectable,
  CdkMenuTrigger,
} from "@angular/cdk/menu";
import { FocusMonitor } from "@angular/cdk/a11y";
import type { ConnectedPosition } from "@angular/cdk/overlay";
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  computed,
  inject,
  input,
  isDevMode,
  booleanAttribute,
} from "@angular/core";
import { IconComponent } from "../icon/icon.component";
import { MenuDividerComponent } from "./menu-divider.component";

/**
 * The kit menu on Angular CDK Menu: the mat-menu look and behaviour, with dense control-model sizes for app
 * chrome. Keyboard (arrows, Home/End, typeahead, Escape back to the trigger), roles, submenus, outside-click close and
 * the overlay come from CDK; the kit adds the look, the position and the divider.
 *
 *     <button type="button" mat-button [dswMenuTriggerFor]="sort">Sort</button>
 *     <ng-template #sort>
 *       <dsw-menu>
 *         <button type="button" dswMenuItem icon="copy" hint="Ctrl C" (cdkMenuItemTriggered)="copy()">Copy</button>
 *         <button type="button" cdkMenuItemRadio dswMenuItem [cdkMenuItemChecked]="by() === 'name'">Name</button>
 *         <dsw-menu-divider />
 *         <button type="button" dswMenuItem="danger" (cdkMenuItemTriggered)="remove()">Delete</button>
 *         <button type="button" dswMenuItem [cdkMenuItemDisabled]="true">Archive</button>
 *       </dsw-menu>
 *     </ng-template>
 *
 * Import `DSW_MENU`, plus `CdkMenuItemRadio` or `CdkMenuItemCheckbox` from `@angular/cdk/menu` where the template writes
 * one: a `dswMenuItem` without them is a CDK menu item by itself. A submenu is a `dswMenuItem` with `[dswMenuTriggerFor]` and its own
 * `<dsw-menu>` template. Default rows are `--dsw-row`; `size="xs"` or `size="sm"` makes them `--dsw-row-dense`.
 */

/** Control-model sizes accepted by `dsw-menu`: `xs`/`sm` are `--dsw-row-dense` rows, `md`/`lg` keep `--dsw-row`. */
export enum DswMenuSize {
  Xs = "xs",
  Sm = "sm",
  Md = "md",
  Lg = "lg",
}

/** Dense rows for the control model's xs/sm sizes; md/lg and unset keep the default rows. */
const DENSE_SIZE: Record<`${DswMenuSize}`, boolean> = {
  [DswMenuSize.Xs]: true,
  [DswMenuSize.Sm]: true,
  [DswMenuSize.Md]: false,
  [DswMenuSize.Lg]: false,
};

/** Below the trigger with start edges aligned; above when there is no room below; end-aligned when no room inline. */
export const DSW_MENU_POSITIONS: readonly ConnectedPosition[] = [
  { originX: "start", originY: "bottom", overlayX: "start", overlayY: "top" },
  { originX: "start", originY: "top", overlayX: "start", overlayY: "bottom" },
  { originX: "end", originY: "bottom", overlayX: "end", overlayY: "top" },
  { originX: "end", originY: "top", overlayX: "end", overlayY: "bottom" },
];

/**
 * Opens a `dsw-menu` template: `<button type="button" mat-button [dswMenuTriggerFor]="menu">`. Top-level triggers open below the
 * origin at the kit's position; on a submenu item inside a menu, CDK's adjacent submenu position stays in place.
 */
@Directive({
  selector: "[dswMenuTriggerFor]",
  hostDirectives: [
    {
      directive: CdkMenuTrigger,
      inputs: [
        "cdkMenuTriggerFor: dswMenuTriggerFor",
        "cdkMenuTriggerData: dswMenuTriggerData",
      ],
      outputs: ["cdkMenuOpened: dswMenuOpened", "cdkMenuClosed: dswMenuClosed"],
    },
  ],
})
export class MenuTriggerDirective {
  constructor() {
    const trigger = inject(CdkMenuTrigger, { self: true });
    // Top-level only: a submenu trigger has a parent CDK_MENU and keeps CDK's adjacent side position.
    if (!inject(CDK_MENU, { optional: true })) {
      trigger.menuPosition = [...DSW_MENU_POSITIONS];
    }
  }
}

/**
 * The menu panel (`CdkMenu`): surface-container, square corners, level-2 shadow, 112–280px wide, 8px block padding.
 * Default rows are `--dsw-row`; `size="xs"` or `size="sm"` gives `--dsw-row-dense` rows for app chrome.
 */
@Component({
  selector: "dsw-menu",
  hostDirectives: [CdkMenu],
  template: `<ng-content />`,
  styleUrl: "./menu.component.scss",
  host: {
    class: "dsw-menu",
    "[class.dsw-menu-xs]": "size() === 'xs'",
    "[class.dsw-menu-sm]": "size() === 'sm'",
    "[class.dsw-menu-md]": "size() === 'md'",
    "[class.dsw-menu-lg]": "size() === 'lg'",
    "[class.dsw-menu-dense]": "dense()",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuComponent {
  /** Control-model size: `xs`/`sm` `--dsw-row-dense` rows, `md`/`lg` or unset `--dsw-row`. */
  readonly size = input<`${DswMenuSize}` | "">("");
  protected readonly dense = computed(() => {
    const size = this.size();
    return size === "" ? false : DENSE_SIZE[size];
  });
}

/**
 * Makes a `dswMenuItem` a CDK menu item, with its role, keys, `cdkMenuItemDisabled` and `cdkMenuItemTriggered`. A row that
 * writes a CDK item directive (`cdkMenuItemRadio`, `cdkMenuItemCheckbox`, `cdkMenuItem`) has its item from there.
 */
@Directive({
  selector:
    "[dswMenuItem]:not([cdkMenuItem]):not([cdkMenuItemRadio]):not([cdkMenuItemCheckbox])",
  hostDirectives: [
    {
      directive: CdkMenuItem,
      inputs: ["cdkMenuItemDisabled", "cdkMenuitemTypeaheadLabel"],
      outputs: ["cdkMenuItemTriggered"],
    },
  ],
})
export class MenuItemBehaviorDirective {}

/**
 * A mat-menu row, `--dsw-row` high (`--dsw-row-dense` via `dsw-menu size="xs|sm"`): a CDK menu item, or a radio or checkbox item with
 * `cdkMenuItemRadio` or `cdkMenuItemCheckbox`. `current` marks the row in force, such as the sort that applies
 * (`aria-current` and a Check at the row's end). `icon` draws a leading kit icon (or project an `svg[appIcon]`),
 * `hint` adds a trailing shortcut, `dswMenuItem="danger"` (or `danger`) colours a destructive action, and radio and
 * checkbox items show a Check icon while checked and keep its space while not. An item with `[dswMenuTriggerFor]`
 * draws the submenu chevron.
 */
@Component({
  selector: "[dswMenuItem]",
  imports: [IconComponent],
  template: `
    @if (selectable) {
      <svg appIcon name="check" class="check"></svg>
    } @else {
      <ng-content select="svg[appIcon], [dswMenuIcon]" />
      @if (icon()) {
        <svg appIcon [name]="icon()" class="icon"></svg>
      }
    }
    <span class="label"><ng-content /></span>
    @if (hint()) {
      <span class="hint">{{ hint() }}</span>
    }
    @if (submenu) {
      <svg appIcon name="chevron-right" class="submenu"></svg>
    }
    @if (marked()) {
      <svg appIcon name="check" class="current"></svg>
    }
  `,
  styleUrl: "./menu-item.component.scss",
  host: {
    class: "dsw-menu-item",
    draggable: "false",
    "[class.dsw-menu-item-danger]": "isDanger()",
    "[attr.aria-current]": "marked() ? 'true' : null",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuItemComponent {
  private readonly el =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** A kit or app icon name drawn before the label; radio and checkbox items draw their Check icon instead. */
  readonly icon = input("");
  /** The row in force: `aria-current` and a Check at its end. A radio or checkbox item keeps its own check instead. */
  readonly current = input(false, { transform: booleanAttribute });
  /** A short trailing label, such as a shortcut. */
  readonly hint = input("");
  /** `dswMenuItem="danger"` colours the row with the danger role; an empty value is a normal item. */
  readonly dswMenuItem = input<"" | "danger">("");
  /** Optional boolean form of `dswMenuItem="danger"`. */
  readonly danger = input(false, { transform: booleanAttribute });
  protected readonly selectable =
    inject(CdkMenuItemSelectable, { self: true, optional: true }) !== null;
  protected readonly submenu =
    inject(CdkMenuTrigger, { self: true, optional: true }) !== null;
  protected readonly marked = computed(
    () => this.current() && !this.selectable,
  );
  protected readonly isDanger = computed(
    () =>
      this.danger() ||
      this.dswMenuItem() === "danger" ||
      this.el.getAttribute("dswMenuItem") === "danger",
  );

  constructor() {
    inject(FocusMonitor).monitor(this.el);
    const item = inject(CdkMenuItem, { self: true, optional: true });
    if (isDevMode() && !item) {
      afterNextRender(() => {
        throw new Error(
          "dswMenuItem has no menu item behind it: import DSW_MENU whole, and the CDK item directive the row writes (@angular/cdk/menu)",
        );
      });
    }
  }
}

export const DSW_MENU = [
  MenuTriggerDirective,
  MenuComponent,
  MenuItemBehaviorDirective,
  MenuItemComponent,
  MenuDividerComponent,
] as const;
