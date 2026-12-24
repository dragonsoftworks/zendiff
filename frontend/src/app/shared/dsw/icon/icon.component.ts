// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-210-g957ce765; rerun bin/preset.
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  Directive,
  inject,
  input,
} from "@angular/core";
import { DSW_ICONS, DSW_KIT_ICONS, type DswIconElement } from "./icons";

/** The four icon sizes, mapping 1:1 to --dsw-icon-xs (12), sm (14), md (16) and lg (20). */
export enum DswIconSize {
  Xs = "xs",
  Sm = "sm",
  Md = "md",
  Lg = "lg",
}

/**
 * Icon and running text on one line, e.g. `<span dswIconText><svg appIcon name="copy"></svg> Copy</span>`.
 * Inline flex, centred, with a tight gap (icon/icon.scss).
 */
@Directive({
  selector: "[dswIconText]",
  host: { class: "dsw-icon-text" },
})
export class IconTextDirective {}

/**
 * Lucide icon in the current text colour, drawn on the `<svg>` itself: `<svg appIcon name="check"></svg>`.
 * A `brand-*` name is a logo, filled; `x` is the close cross and `brand-x` the network.
 * A square block-level flex item; an icon beside running text goes in a `dswIconText` wrapper.
 * `size` is xs, sm, md or lg (default: inherit --dsw-control-icon inside a kit control, else md).
 * Decorative unless `label` is set. Names come from the kit set (DswIconName) and the app's provideDswIcons() sets.
 */
@Component({
  // On the <svg> itself: buttons and flex rows align the svg directly, with no wrapper.
  selector: "svg[appIcon]",
  host: {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "[class.dsw-icon-xs]": "size() === 'xs'",
    "[class.dsw-icon-sm]": "size() === 'sm'",
    "[class.dsw-icon-md]": "size() === 'md'",
    "[class.dsw-icon-lg]": "size() === 'lg'",
    "[attr.role]": "label() ? 'img' : null",
    "[attr.aria-label]": "label() || null",
    "[attr.aria-hidden]": "label() ? null : 'true'",
  },
  template: `
    <!-- eslint-disable-next-line dsw/template-no-track-index -- lists-track-stable-ids: static SVG parts of one icon, replaced as a whole, no row state -->
    @for (el of elements(); track $index) {
      @switch (el.tag) {
        @case ("path") {
          <svg:path
            [attr.d]="el.attrs['d']"
            [attr.fill]="el.filled ? 'currentColor' : null"
            [attr.stroke]="el.filled ? 'none' : null"
            [attr.transform]="el.filled ? 'translate(2 2) scale(0.8333)' : null"
          />
        }
        @case ("circle") {
          <svg:circle
            [attr.cx]="el.attrs['cx']"
            [attr.cy]="el.attrs['cy']"
            [attr.r]="el.attrs['r']"
          />
        }
        @case ("line") {
          <svg:line
            [attr.x1]="el.attrs['x1']"
            [attr.y1]="el.attrs['y1']"
            [attr.x2]="el.attrs['x2']"
            [attr.y2]="el.attrs['y2']"
          />
        }
        @case ("rect") {
          <svg:rect
            [attr.x]="el.attrs['x']"
            [attr.y]="el.attrs['y']"
            [attr.width]="el.attrs['width']"
            [attr.height]="el.attrs['height']"
            [attr.rx]="el.attrs['rx']"
          />
        }
      }
    }
  `,
  styleUrl: "./icon.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IconComponent {
  /** A kit icon name (DswIconName) or one an app added with provideDswIcons(). */
  readonly name = input.required<string>();
  /** `size="xs|sm|md|lg"`; unset inherits --dsw-control-icon inside a kit control, else md. */
  readonly size = input<`${DswIconSize}` | "">("");
  readonly label = input<string>();

  // App sets come after the kit's, so an app icon with a kit name replaces it.
  private readonly icons = new Map<string, readonly DswIconElement[]>(
    [DSW_KIT_ICONS, ...(inject(DSW_ICONS, { optional: true }) ?? [])].flatMap(
      (set) => Object.entries(set),
    ),
  );
  protected readonly elements = computed(
    (): readonly DswIconElement[] => this.icons.get(this.name()) ?? [],
  );
}

export const DSW_ICON = [IconComponent, IconTextDirective] as const;
