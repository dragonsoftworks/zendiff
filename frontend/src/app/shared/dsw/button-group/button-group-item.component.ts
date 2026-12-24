// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { DecimalPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { ToolbarWidget } from "@angular/aria/toolbar";
import { ButtonGroupComponent } from "./button-group.component";

/**
 * One item of a `dsw-button-group`: a native `<button type="button">` whose accessible state is `aria-pressed`; the group owns
 * the selected value and the host toolbar gives roving focus and arrow keys. `count` appends a formatted suffix:
 * `12` renders "All (12)" (locale grouping via DecimalPipe).
 */
@Component({
  selector: "button[dswButtonGroupItem]",
  imports: [DecimalPipe],
  hostDirectives: [{ directive: ToolbarWidget, inputs: ["disabled"] }],
  template: `
    <span class="segment">
      <span class="text"
        ><span class="label"><ng-content /></span>
        @if (count() !== undefined) {
          <span class="count" [class.count-segmented]="segmented()"
            >{{ prefix() }}({{ count() | number }})</span
          >
        }
      </span>
    </span>
  `,
  styleUrl: "./button-group-item.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-button-group-item",
    "[attr.data-variant]": "variant()",
    "[attr.aria-pressed]": "selected() ? 'true' : 'false'",
    "[attr.aria-disabled]": "disabledState() ? 'true' : null",
    "(click)": "onClick()",
    "(keydown)": "onKeydown($event)",
  },
})
export class ButtonGroupItemComponent {
  /** The item's value; matched against the group's `value`. */
  readonly value = input.required<string>();
  /** Optional trailing count: `12` renders "(12)" after the label. */
  readonly count = input<number>();

  private readonly widget = inject(ToolbarWidget);
  private readonly group = inject(ButtonGroupComponent);

  protected readonly variant = computed(() => this.group.variant());
  protected readonly segmented = computed(() => this.variant() === "segmented");
  protected readonly selected = computed(() =>
    this.group.isSelected(this.value()),
  );
  protected readonly disabledState = computed(
    () => this.group.disabledState() || this.widget.disabled(),
  );
  protected readonly prefix = computed(() => (this.segmented() ? "" : " "));

  protected onClick(): void {
    this.activate();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (event.defaultPrevented) return;
    if (this.disabledState()) return;
    event.preventDefault();
    this.activate();
  }

  private activate(): void {
    if (this.disabledState()) return;
    this.group.toggle(this.value());
  }
}
