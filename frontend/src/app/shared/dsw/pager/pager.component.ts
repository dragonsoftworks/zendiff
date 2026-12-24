// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Directionality } from "@angular/cdk/bidi";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
} from "@angular/core";
import { ButtonDirective } from "../button/button";
import { IconComponent } from "../icon/icon.component";

/**
 * Previous and next with "n of m": `<dsw-pager [(page)]="page" [total]="pages" />`. `page` counts from one and is
 * kept inside 1..total. A boundary button is aria-disabled (it keeps focus) and does nothing. Native buttons give Tab,
 * Enter and Space; ArrowLeft and ArrowRight inside the pager also step; they and the chevrons follow the reading direction. `label` names the group (unset: no name).
 * Nothing renders when there is one page or none, and the pager then takes no room, not even a gap.
 */
@Component({
  selector: "dsw-pager",
  imports: [ButtonDirective, IconComponent],
  template: `
    @if (total() > 1) {
      <nav
        class="pager"
        tabindex="0"
        [attr.aria-label]="label() || null"
        (keydown.arrowleft)="step(isRtl() ? 1 : -1, $event)"
        (keydown.arrowright)="step(isRtl() ? -1 : 1, $event)"
      >
        <button
          dswButton="quiet"
          icon
          type="button"
          class="previous"
          [disabled]="current() <= 1"
          i18n-aria-label="@@dsw.pager.previous"
          aria-label="Previous page"
          (click)="step(-1)"
        >
          <svg
            appIcon
            [name]="isRtl() ? 'chevron-right' : 'chevron-left'"
          ></svg>
        </button>
        <span class="position" aria-live="polite" aria-atomic="true"
          ><ng-container i18n="@@dsw.pager.position"
            >{{ current() }} of {{ total() }}</ng-container
          ></span
        >
        <button
          dswButton="quiet"
          icon
          type="button"
          class="next"
          [disabled]="current() >= total()"
          i18n-aria-label="@@dsw.pager.next"
          aria-label="Next page"
          (click)="step(1)"
        >
          <svg
            appIcon
            [name]="isRtl() ? 'chevron-left' : 'chevron-right'"
          ></svg>
        </button>
      </nav>
    }
  `,
  styleUrl: "./pager.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[class.dsw-nothing]": "total() <= 1" },
})
export class PagerComponent {
  /** The current page, one-based. */
  readonly page = model(1);
  /** How many pages there are. */
  readonly total = input.required<number>();
  /** The accessible name of the pager; when unset the pager is named only by its role. */
  readonly label = input<string>();

  private readonly direction = inject(Directionality).valueSignal;
  protected readonly isRtl = computed(() => this.direction() === "rtl");
  protected readonly current = computed(() =>
    Math.min(Math.max(this.page(), 1), Math.max(this.total(), 1)),
  );

  protected step(by: -1 | 1, event?: Event): void {
    event?.preventDefault();
    const next = this.current() + by;
    if (next >= 1 && next <= this.total()) this.page.set(next);
  }
}
