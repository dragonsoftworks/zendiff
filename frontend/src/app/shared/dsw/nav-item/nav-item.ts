// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-251-g2c05d727; rerun bin/preset.
import { booleanAttribute, Directive, input } from "@angular/core";

/**
 * One row of a navigation list: a rail, a page outline, a drawer. A dense row, the control target on touch; long text
 * wraps and the row grows. The current look follows `aria-current` alone (any value but `false`), so
 * `routerLinkActive ariaCurrentWhenActive` sets it. `sub` indents one level. A leading icon sits a label gap before
 * the text. The browser's own link drag is off, so a pointer that slips during a click still clicks.
 *
 *     <a dswNavItem routerLink="/a" routerLinkActive ariaCurrentWhenActive="page"><svg appIcon name="file"></svg>A</a>
 *     <a dswNavItem sub href="#b" [attr.aria-current]="current() ? 'location' : null">B</a>
 *     <button type="button" dswNavItem>C</button>
 */
@Directive({
  selector: "a[dswNavItem], button[dswNavItem]",
  host: {
    class: "dsw-nav-item",
    draggable: "false",
    "[class.dsw-nav-item-sub]": "sub()",
  },
})
export class NavItemDirective {
  /** One level of indent. */
  readonly sub = input(false, { transform: booleanAttribute });
}
