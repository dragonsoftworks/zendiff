import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatMenuModule } from "@angular/material/menu";
import { IconComponent } from "../../../shared/ui/icon/icon.component";
import type { IconName } from "../../../shared/ui/icon/icons";
import { ReviewDecision } from "../data/review.facade";

function actionLabel(decision: ReviewDecision): string {
  switch (decision) {
    case ReviewDecision.APPROVE:
      return $localize`:@@review.decision.action.approve:Approve`;
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return $localize`:@@review.decision.action.approveSuggestions:Approve with suggestions`;
    case ReviewDecision.WAIT:
      return $localize`:@@review.decision.action.wait:Wait for author`;
    case ReviewDecision.REJECT:
      return $localize`:@@review.decision.action.reject:Reject`;
    case ReviewDecision.COMMENT:
      return $localize`:@@review.decision.action.comment:Comment`;
    case ReviewDecision.RESET:
      return $localize`:@@review.decision.action.reset:Reset decision`;
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

function currentLabel(decision: ReviewDecision): string {
  switch (decision) {
    case ReviewDecision.APPROVE:
      return $localize`:@@review.decision.current.approve:Approved`;
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return $localize`:@@review.decision.current.approveSuggestions:Approved with suggestions`;
    case ReviewDecision.WAIT:
      return $localize`:@@review.decision.current.wait:Waiting for author`;
    case ReviewDecision.REJECT:
      return $localize`:@@review.decision.current.reject:Rejected`;
    case ReviewDecision.COMMENT:
      return $localize`:@@review.decision.current.comment:Commented`;
    case ReviewDecision.RESET:
      return $localize`:@@review.decision.action.approve:Approve`;
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

function decisionIcon(decision: ReviewDecision): IconName {
  switch (decision) {
    case ReviewDecision.APPROVE:
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return "circle-check";
    case ReviewDecision.WAIT:
      return "clock";
    case ReviewDecision.REJECT:
      return "circle-x";
    case ReviewDecision.COMMENT:
      return "message-square";
    case ReviewDecision.RESET:
      return "refresh-cw";
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

function decisionTone(decision: ReviewDecision | undefined): string {
  switch (decision) {
    case ReviewDecision.APPROVE:
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return "tone-success";
    case ReviewDecision.WAIT:
      return "tone-warning";
    case ReviewDecision.REJECT:
      return "tone-danger";
    case ReviewDecision.COMMENT:
    case ReviewDecision.RESET:
    case undefined:
      return "tone-neutral";
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

/**
 * Split button for recording a pull request review decision.
 * Lists only the provider's `decisionOptions`, shows optimistic pending and failed/Retry states,
 * and marks the currently active decision in the menu.
 */
import { TokenLinkComponent } from "../../../shared/ui/token-link.component";

@Component({
  selector: "app-decision-button",
  imports: [TokenLinkComponent, IconComponent, MatButtonModule, MatMenuModule],
  template: `
    @if (decisionOptions().length > 0) {
      <div class="decision-wrap">
        <div
          class="decision-split"
          role="group"
          i18n-aria-label="@@review.decision.groupLabel"
          aria-label="Review decision"
        >
          <button
            mat-stroked-button
            type="button"
            class="decision-main"
            [class]="mainTone()"
            [disabled]="isDisabled() || mainTarget() === undefined"
            [attr.aria-busy]="pending() ? 'true' : null"
            [attr.aria-label]="mainAriaLabel()"
            (click)="onMainClick()"
          >
            @if (activeDecision(); as current) {
              <svg appIcon [name]="iconFor(current)" [size]="14"></svg>
            }
            <span>{{ mainText() }}</span>
          </button>
          <button
            mat-stroked-button
            type="button"
            class="decision-toggle"
            [disabled]="isDisabled()"
            [matMenuTriggerFor]="decisionMenu"
            i18n-aria-label="@@review.decision.moreOptions"
            aria-label="More decision options"
          >
            <svg appIcon name="chevron-down" [size]="14"></svg>
          </button>
        </div>

        <mat-menu #decisionMenu="matMenu">
          @for (option of decisionOptions(); track option) {
            <button
              mat-menu-item
              type="button"
              [class.current]="option === activeDecision()"
              [disabled]="isOptionDisabled(option)"
              [attr.aria-current]="option === activeDecision() ? 'true' : null"
              [attr.data-decision]="option"
              (click)="onOptionClick(option)"
            >
              <span class="menu-option" [class]="toneFor(option)">
                <svg appIcon [name]="iconFor(option)" [size]="14"></svg>
                <span class="menu-label">{{ optionLabel(option) }}</span>
                @if (option === activeDecision()) {
                  <svg
                    appIcon
                    name="check"
                    [size]="14"
                    class="menu-check"
                  ></svg>
                }
              </span>
            </button>
          }
        </mat-menu>

        @if (pending()) {
          <span
            class="pending-badge"
            role="status"
            i18n="@@review.decision.pending"
            >Sending…</span
          >
        }

        @if (error(); as err) {
          <div class="error-bar" role="alert">
            <svg appIcon name="circle-alert" [size]="14"></svg>
            <span class="error-msg">{{ err }}</span>
            @if (tokenUrl(); as url) {
              <app-token-link [url]="url" />
            }
            <button
              mat-stroked-button
              type="button"
              class="retry-btn"
              (click)="retry.emit()"
              i18n="@@review.decision.retry"
            >
              Retry
            </button>
          </div>
        }
      </div>
    }
  `,
  styleUrl: "./decision-button.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DecisionButtonComponent {
  readonly decision = input<ReviewDecision | undefined>(undefined);
  readonly decisionOptions = input.required<readonly ReviewDecision[]>();
  readonly pending = input(false);
  readonly error = input<string | undefined>(undefined);
  readonly tokenUrl = input<string | undefined>(undefined);
  readonly disabled = input(false);

  readonly decide = output<ReviewDecision>();
  readonly retry = output<void>();

  protected readonly optionLabel = actionLabel;
  protected readonly iconFor = decisionIcon;
  protected readonly toneFor = decisionTone;

  protected readonly activeDecision = computed<ReviewDecision | undefined>(
    () => {
      const current = this.decision();
      return current === undefined || current === ReviewDecision.RESET
        ? undefined
        : current;
    },
  );
  protected readonly isDisabled = computed(
    () => this.disabled() || this.pending(),
  );
  protected readonly mainTarget = computed<ReviewDecision | undefined>(() => {
    const options = this.decisionOptions();
    const current = this.activeDecision();
    if (current !== undefined) {
      if (options.includes(ReviewDecision.RESET)) {
        return ReviewDecision.RESET;
      }
      if (
        current !== ReviewDecision.APPROVE &&
        options.includes(ReviewDecision.APPROVE)
      ) {
        return ReviewDecision.APPROVE;
      }
      return undefined;
    }
    if (options.includes(ReviewDecision.APPROVE)) {
      return ReviewDecision.APPROVE;
    }
    return options.find((o) => o !== ReviewDecision.RESET) ?? options[0];
  });
  protected readonly mainText = computed(() => {
    const current = this.activeDecision();
    if (current !== undefined) {
      return currentLabel(current);
    }
    const target = this.mainTarget();
    return target === undefined
      ? actionLabel(ReviewDecision.APPROVE)
      : actionLabel(target);
  });
  protected readonly mainTone = computed(() =>
    decisionTone(this.activeDecision()),
  );
  protected readonly mainAriaLabel = computed(() => {
    const current = this.activeDecision();
    const target = this.mainTarget();
    if (current === undefined || target === undefined) {
      return null;
    }
    const status = currentLabel(current);
    const action = actionLabel(target);
    return $localize`:@@review.decision.mainAria:${status}:status: — ${action}:action:`;
  });

  protected isOptionDisabled(option: ReviewDecision): boolean {
    return (
      this.isDisabled() ||
      (option === ReviewDecision.RESET && this.activeDecision() === undefined)
    );
  }

  protected onMainClick(): void {
    const target = this.mainTarget();
    if (this.isDisabled() || target === undefined) {
      return;
    }
    this.decide.emit(target);
  }

  protected onOptionClick(option: ReviewDecision): void {
    if (this.isOptionDisabled(option) || option === this.activeDecision()) {
      return;
    }
    this.decide.emit(option);
  }
}
