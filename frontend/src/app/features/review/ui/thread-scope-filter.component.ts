import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { ButtonGroupComponent } from "../../../shared/dsw/button-group/button-group.component";
import { ButtonGroupItemComponent } from "../../../shared/dsw/button-group/button-group-item.component";
import { ThreadScope } from "../data/review-ui.facade";
import type { ThreadScopeCounts } from "../data/review-ui.facade";

function scopeOf(value: string): ThreadScope | undefined {
  switch (value) {
    case "active":
      return ThreadScope.Active;
    case "resolved":
      return ThreadScope.Resolved;
    case "all":
      return ThreadScope.All;
    default:
      return undefined;
  }
}

interface ScopeOption {
  readonly id: ThreadScope;
  readonly label: string;
  readonly count: number;
}

/** Active / Resolved / All segmented toggle with live counts and `aria-pressed` state. */
@Component({
  selector: "app-thread-scope-filter",
  imports: [ButtonGroupComponent, ButtonGroupItemComponent],
  template: `
    <dsw-button-group
      class="scope-filter"
      [value]="scope()"
      (valueChange)="selectValue($event)"
      i18n-aria-label="@@review.threads.scope.label"
      aria-label="Filter threads"
    >
      @for (option of options(); track option.id) {
        <button
          dswButtonGroupItem
          type="button"
          class="scope-btn"
          [value]="option.id"
          [count]="option.count"
        >
          {{ option.label }}
        </button>
      }
    </dsw-button-group>
  `,
  styleUrl: "./thread-scope-filter.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThreadScopeFilterComponent {
  readonly scope = input.required<ThreadScope>();
  readonly counts = input.required<ThreadScopeCounts>();
  readonly scopeChange = output<ThreadScope>();

  protected readonly options = computed((): readonly ScopeOption[] => {
    const counts = this.counts();
    return [
      {
        id: ThreadScope.Active,
        label: $localize`:@@review.threads.scope.active:Active`,
        count: counts.active,
      },
      {
        id: ThreadScope.Resolved,
        label: $localize`:@@review.threads.scope.resolved:Resolved`,
        count: counts.resolved,
      },
      {
        id: ThreadScope.All,
        label: $localize`:@@review.threads.scope.all:All`,
        count: counts.all,
      },
    ];
  });

  protected selectValue(value: string | readonly string[] | null): void {
    const next = typeof value === "string" ? scopeOf(value) : undefined;
    if (next !== undefined && next !== this.scope()) {
      this.scopeChange.emit(next);
    }
  }
}
