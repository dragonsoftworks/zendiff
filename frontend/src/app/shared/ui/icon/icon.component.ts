import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { ICONS, type IconElement, type IconName } from "./icons";

/** Inline Lucide icon in the current text colour. Decorative unless `label` is set. */
@Component({
  // On the <svg> itself, as lucide-angular did: buttons and flex rows align the svg directly, with no wrapper.
  selector: "svg[appIcon]",
  host: {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "[attr.width]": "size()",
    "[attr.height]": "size()",
    "[attr.role]": "label() ? 'img' : null",
    "[attr.aria-label]": "label() || null",
    "[attr.aria-hidden]": "label() ? null : 'true'",
  },
  template: `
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
  // Inline svg on the text baseline sits high: its bottom edge rests on the baseline and it
  // pushes the line box up, so the label drops. `middle` centres it on the text, in any
  // Material button label or inline row.
  styles: `
    :host {
      vertical-align: middle;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  readonly size = input(16);
  readonly label = input<string>();
  protected readonly elements = computed(
    (): readonly IconElement[] => ICONS[this.name()],
  );
}
