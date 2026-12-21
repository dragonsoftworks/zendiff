import { DecimalPipe } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { ThreadScope } from "../data/threads";
import type { ThreadScopeCounts } from "../data/threads";

interface ScopeOption {
  readonly id: ThreadScope;
  readonly label: string;
  readonly count: number;
}

/** Active / Resolved / All segmented toggle with live counts and `aria-pressed` state. */
@Component({
  selector: "app-thread-scope-filter",
  imports: [DecimalPipe],
  template: `
    <div
      class="scope-filter"
      role="group"
      i18n-aria-label="@@review.threads.scope.label"
      aria-label="Filter threads"
    >
      @for (option of options(); track option.id) {
        <button
          type="button"
          class="scope-btn"
          [class.active]="scope() === option.id"
          [attr.aria-pressed]="scope() === option.id"
          (click)="select(option.id)"
        >
          {{ option.label }}
          <span class="count">({{ option.count | number }})</span>
        </button>
      }
    </div>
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

  protected select(scope: ThreadScope): void {
    this.scopeChange.emit(scope);
  }
}
