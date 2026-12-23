// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
} from "@angular/core";
import { DSW_ICONS, DSW_KIT_ICONS, type DswIconElement } from "./icons";

/** The two icon sizes: sm is --dsw-icon-md (16 px), md is --dsw-icon-lg (24 px). */
export enum DswIconSize {
  Sm = "sm",
  Md = "md",
}

/**
 * Lucide icon in the current text colour, drawn on the `<svg>` itself: `<svg appIcon name="check"></svg>`.
 * A block-level flex item by default (no baseline gap in buttons and flex rows); add `inline` for running text.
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
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "[class.dsw-icon-md]": "size() === 'md'",
    "[class.dsw-icon-inline]": "inline()",
    "[attr.role]": "label() ? 'img' : null",
    "[attr.aria-label]": "label() || null",
    "[attr.aria-hidden]": "label() ? null : 'true'",
  },
  template: `
    <!-- dsw-allow template-no-track-index: static SVG parts of one icon, replaced as a whole, no row state -->
    @for (el of elements(); track $index) {
      @switch (el.tag) {
        @case ("path") {
          <svg:path [attr.d]="el.attrs['d']" />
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
  /** `size="md"` in a template, or DswIconSize.Md. */
  readonly size = input<`${DswIconSize}`>(DswIconSize.Sm);
  /** `inline` in a template: inline-block, vertically aligned -0.125em to the text of a sentence. */
  readonly inline = input(false, { transform: booleanAttribute });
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
