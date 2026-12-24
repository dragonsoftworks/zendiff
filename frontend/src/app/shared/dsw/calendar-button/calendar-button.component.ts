// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  viewChild,
} from "@angular/core";
import { provideNativeDateAdapter } from "@angular/material/core";
import {
  DateRange,
  MatCalendar,
  MatDatepickerModule,
} from "@angular/material/datepicker";
import { ButtonDirective } from "../button/button";
import { FormFieldComponent } from "../form-field/form-field.component";
import { IconComponent } from "../icon/icon.component";
import {
  DswPopoverTemplateDirective,
  DswPopoverTriggerDirective,
} from "../popover/popover.component";
import { formatIsoDate, parseIsoDate } from "./iso-date";

/**
 * A calendar beside the date field: the field's value stays an ISO `YYYY-MM-DD` string, typed or picked. It goes into the
 * suffix slot of a `dsw-form-field type="date"`:
 *
 *     <dsw-form-field type="date" label="Review date" [formControl]="date">
 *       <dsw-calendar-button dswFieldSuffix min="2026-01-01" />
 *     </dsw-form-field>
 *
 * With a fine pointer it replaces the browser's picker icon; on touch, and in a browser whose icon cannot be hidden, it is
 * not shown and the browser's own picker stays. The calendar opens in the kit popover on the chosen day; picking a day
 * closes it and focuses the field. A disabled or read-only field does not open it.
 */
@Component({
  selector: "dsw-calendar-button",
  imports: [
    ButtonDirective,
    DswPopoverTemplateDirective,
    DswPopoverTriggerDirective,
    IconComponent,
    MatDatepickerModule,
  ],
  providers: [provideNativeDateAdapter()],
  // A click on the field's frame focuses the input, which would take the focus from the calendar.
  host: { "(click)": "$event.stopPropagation()" },
  template: `
    <button
      dswButton="quiet"
      icon
      size="xs"
      type="button"
      aria-label="Open calendar"
      i18n-aria-label="@@dsw.calendar-button.open"
      [disabled]="!field.editable()"
      [dswPopoverTrigger]="panel"
    >
      <svg appIcon name="calendar"></svg>
    </button>
    <ng-template #panel dswPopover>
      <mat-calendar
        class="calendar"
        [selected]="selected()"
        [startAt]="selected().start"
        [minDate]="minDate()"
        [maxDate]="maxDate()"
        (selectedChange)="pick($event)"
      />
    </ng-template>
  `,
  styleUrl: "./calendar-button.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarButtonComponent {
  /** The first day that can be picked, `YYYY-MM-DD`; empty: no limit. */
  readonly min = input("");
  /** The last day that can be picked, `YYYY-MM-DD`; empty: no limit. */
  readonly max = input("");

  protected readonly field = inject(FormFieldComponent);
  private readonly trigger = viewChild.required(DswPopoverTriggerDirective);
  private readonly calendar = viewChild<MatCalendar<Date>>(MatCalendar);

  protected readonly minDate = computed(() => parseIsoDate(this.min()));
  protected readonly maxDate = computed(() => parseIsoDate(this.max()));
  // A one-day range: the calendar reports a pick of the day already chosen for a range, not for a single date.
  protected readonly selected = computed(() => {
    const date = parseIsoDate(this.field.currentValue());
    return new DateRange(date, date);
  });

  constructor() {
    const injector = inject(Injector);
    // The popover's focus trap takes the calendar's first button; the keyboard starts on the day instead.
    effect(() => {
      const calendar = this.calendar();
      if (!calendar) return;
      afterNextRender(
        () => {
          calendar.focusActiveCell();
        },
        { injector },
      );
    });
  }

  protected pick(date: Date | null): void {
    if (!date) return;
    this.trigger().close();
    this.field.pick(formatIsoDate(date));
  }
}
