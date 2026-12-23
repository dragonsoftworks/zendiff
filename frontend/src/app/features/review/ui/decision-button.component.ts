import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { CdkMenuItem } from "@angular/cdk/menu";
import { TokenLinkComponent } from "../../../shared/ui/token-link.component";
import { DSW_MENU } from "../../../shared/dsw/menu/menu.component";
import {
  ButtonDirective,
  ButtonSplitDirective,
} from "../../../shared/dsw/button/button";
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

function decisionTone(
  decision: ReviewDecision | undefined,
): "success" | "warning" | "danger" | "neutral" {
  switch (decision) {
    case ReviewDecision.APPROVE:
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return "success";
    case ReviewDecision.WAIT:
      return "warning";
    case ReviewDecision.REJECT:
      return "danger";
    case ReviewDecision.COMMENT:
    case ReviewDecision.RESET:
    case undefined:
      return "neutral";
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

function toneClass(decision: ReviewDecision | undefined): string {
  return `tone-${decisionTone(decision)}`;
}

interface MenuOptionView {
  readonly option: ReviewDecision;
  readonly label: string;
  readonly icon: IconName;
  readonly tone: string;
  readonly current: boolean;
  readonly disabled: boolean;
}

/**
 * Split button for recording a pull request review decision.
 * Lists only the provider's `decisionOptions`, shows optimistic pending and failed/Retry states,
 * and marks the currently active decision in the menu.
 */
@Component({
  selector: "app-decision-button",
  imports: [
    TokenLinkComponent,
    IconComponent,
    ButtonDirective,
    ButtonSplitDirective,
    DSW_MENU,
    CdkMenuItem,
  ],
  template: `
    @if (decisionOptions().length > 0) {
      <div class="decision-wrap">
        <span
          dswButtonSplit
          class="decision-split"
          i18n-aria-label="@@review.decision.groupLabel"
          aria-label="Review decision"
        >
          <button
            dswButton="secondary"
            size="sm"
            type="button"
            class="decision-main"
            [tone]="mainTone()"
            [disabled]="isDisabled() || mainTarget() === undefined"
            [busy]="pending()"
            [attr.aria-label]="mainAriaLabel()"
            (click)="onMainClick()"
          >
            @if (activeIcon(); as icon) {
              <svg appIcon [name]="icon"></svg>
            }
            <span>{{ mainText() }}</span>
          </button>
          <button
            dswButton="secondary"
            size="sm"
            icon
            tone="accent"
            type="button"
            class="decision-toggle"
            [disabled]="isDisabled()"
            [dswMenuTriggerFor]="decisionMenu"
            i18n-aria-label="@@review.decision.moreOptions"
            aria-label="More decision options"
          >
            <span class="toggle-icon"
              ><svg appIcon name="chevron-down"></svg
            ></span>
          </button>
        </span>

        <ng-template #decisionMenu>
          <dsw-menu>
            @for (item of menuOptions(); track item.option) {
              <button
                cdkMenuItem
                dswMenuItem
                type="button"
                [class.current]="item.current"
                [cdkMenuItemDisabled]="item.disabled"
                [attr.aria-current]="item.current ? 'true' : null"
                [attr.data-decision]="item.option"
                (cdkMenuItemTriggered)="onOptionClick(item.option)"
              >
                <span class="menu-option" [class]="item.tone">
                  <svg appIcon [name]="item.icon" [size]="14"></svg>
                  <span class="menu-label">{{ item.label }}</span>
                  @if (item.current) {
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
          </dsw-menu>
        </ng-template>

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
              dswButton="secondary"
              size="xs"
              tone="accent"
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
  readonly retry = output();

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
  protected readonly mainTone = computed(() => {
    const tone = decisionTone(this.activeDecision());
    return tone === "neutral" ? "" : tone;
  });
  protected readonly activeIcon = computed<IconName | undefined>(() => {
    const current = this.activeDecision();
    return current === undefined ? undefined : decisionIcon(current);
  });
  protected readonly menuOptions = computed<readonly MenuOptionView[]>(() => {
    const active = this.activeDecision();
    const disabled = this.isDisabled();
    return this.decisionOptions().map((option) => ({
      option,
      label: actionLabel(option),
      icon: decisionIcon(option),
      tone: toneClass(option),
      current: option === active,
      disabled:
        disabled || (option === ReviewDecision.RESET && active === undefined),
    }));
  });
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
