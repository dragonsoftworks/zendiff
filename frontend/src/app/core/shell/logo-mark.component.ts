import { ChangeDetectionStrategy, Component } from "@angular/core";

/** The app mark (src-tauri/icons/icon.svg without its background), inlined: the CSP allows no image source. */
@Component({
  selector: "svg[appLogoMark]",
  template: `
    <svg:defs>
      <svg:g id="zd-logo-half">
        <svg:path [attr.d]="body" />
        <svg:path
          [attr.d]="arm"
          fill="none"
          stroke-width="54"
          [attr.stroke-linejoin]="round"
          [attr.stroke-linecap]="round"
        />
        <svg:circle cx="770" cy="785" r="65" />
      </svg:g>
    </svg:defs>
    <svg:g [attr.transform]="fit">
      <svg:use href="#zd-logo-half" class="add" />
      <svg:use href="#zd-logo-half" class="remove" [attr.transform]="flip" />
      <svg:g class="cut" stroke-width="13" [attr.stroke-linecap]="round">
        <svg:path [attr.d]="plus" />
        <svg:path [attr.d]="minus" />
      </svg:g>
    </svg:g>
  `,
  styles: `
    :host {
      flex: none;
    }
    .add {
      fill: var(--app-logo-add);
      stroke: var(--app-logo-add);
    }
    .remove {
      fill: var(--app-logo-remove);
      stroke: var(--app-logo-remove);
    }
    .cut {
      stroke: var(--app-logo-cut);
    }
  `,
  host: {
    viewBox: "170 170 684 684",
    width: "20",
    height: "20",
    "aria-hidden": "true",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LogoMark {
  protected readonly body =
    "M1043 568 C950 525 710 538 624 624 A482 482 0 0 0 1049 1440 Q1090 1438 1122 1430 C990 1440 830 1405 795 1310 C772 1250 778 1180 845 1095 L775 1095 C740 1138 715 1210 722 1290 A405 405 0 0 1 1043 568 Z";
  protected readonly arm = "M770 785 H1062 L795 1115";
  protected readonly plus = "M742 785 H798 M770 757 V813";
  protected readonly minus = "M1132 1145 H1188";
  protected readonly round = "round";
  protected readonly fit =
    "translate(512 512) scale(0.64) translate(-965 -965)";
  protected readonly flip = "rotate(180 965 965)";
}
