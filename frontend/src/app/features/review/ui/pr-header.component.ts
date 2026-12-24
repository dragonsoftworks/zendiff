import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { MatTooltipModule } from "@angular/material/tooltip";
import { BareListDirective } from "../../../shared/dsw/bare-list/bare-list";
import { ButtonDirective } from "../../../shared/dsw/button/button";
import { ButtonGroupComponent } from "../../../shared/dsw/button-group/button-group.component";
import { ButtonGroupItemComponent } from "../../../shared/dsw/button-group/button-group-item.component";
import { FocusRingDirective } from "../../../shared/dsw/focus-ring/focus-ring";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { DswTagComponent } from "../../../shared/dsw/tag/tag.component";
import { TruncateDirective } from "../../../shared/dsw/truncate/truncate";
import { DiffMode } from "../../../shared/ui/diff-editor/diff-editor-view-zones";
import { DSW_ICON } from "../../../shared/dsw/icon/icon.component";
import { safeHttpUrl } from "../../../shared/util/app-error";
import { openExternalUrl } from "../../../shared/util/open-external-url";
import type { DswIconName } from "../../../shared/dsw/icon/icons";
import {
  ReviewDecision,
  orderReviewers,
  reviewerLabel,
} from "../data/review.facade";
import type {
  PullRequestDetailResponse,
  Reviewer,
} from "../data/review.facade";
import { DraftBadgeComponent } from "../../../shared/ui/draft-badge.component";
import { DecisionButtonComponent } from "./decision-button.component";

interface ReviewerChip {
  readonly key: string;
  readonly name: string;
  readonly icon: DswIconName;
  readonly tone: string;
  readonly required: boolean;
  readonly text: string;
  readonly tip: string;
  readonly aria: string;
}

function voteText(decision: ReviewDecision, name: string): string {
  switch (decision) {
    case ReviewDecision.APPROVE:
      return $localize`:@@review.header.reviewers.approve:${name}:name: approved`;
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return $localize`:@@review.header.reviewers.approveSuggestions:${name}:name: approved with suggestions`;
    case ReviewDecision.WAIT:
      return $localize`:@@review.header.reviewers.wait:${name}:name: is waiting for the author`;
    case ReviewDecision.REJECT:
      return $localize`:@@review.header.reviewers.reject:${name}:name: rejected`;
    case ReviewDecision.COMMENT:
    case ReviewDecision.RESET:
      return $localize`:@@review.header.reviewers.none:${name}:name: has not voted`;
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

function voteStatus(decision: ReviewDecision): string {
  switch (decision) {
    case ReviewDecision.APPROVE:
      return $localize`:@@review.header.reviewers.status.approve:Approved`;
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return $localize`:@@review.header.reviewers.status.approveSuggestions:Approved with suggestions`;
    case ReviewDecision.WAIT:
      return $localize`:@@review.header.reviewers.status.wait:Waiting for the author`;
    case ReviewDecision.REJECT:
      return $localize`:@@review.header.reviewers.status.reject:Rejected`;
    case ReviewDecision.COMMENT:
    case ReviewDecision.RESET:
      return $localize`:@@review.header.reviewers.status.none:Not voted`;
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

function voteIcon(decision: ReviewDecision): DswIconName {
  switch (decision) {
    case ReviewDecision.APPROVE:
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return "circle-check";
    case ReviewDecision.WAIT:
      return "clock";
    case ReviewDecision.REJECT:
      return "circle-x";
    case ReviewDecision.COMMENT:
    case ReviewDecision.RESET:
      return "circle-dashed";
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

function voteTone(decision: ReviewDecision): string {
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
      return "tone-neutral";
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

function toChip(reviewer: Reviewer): ReviewerChip {
  const name = reviewerLabel(reviewer.identity.displayName);
  const required = reviewer.isRequired === true;
  const base = voteText(reviewer.decision, name);
  const status = voteStatus(reviewer.decision);
  const tip = required
    ? $localize`:@@review.header.reviewers.status.required:${status}:status: · required`
    : status;
  return {
    key: reviewer.identity.id,
    name,
    icon: voteIcon(reviewer.decision),
    tone: voteTone(reviewer.decision),
    required,
    text: required
      ? $localize`:@@review.header.reviewers.required:${base}:vote: (required)`
      : base,
    tip,
    aria: `${name}: ${tip}`,
  };
}

interface ModeOption {
  readonly id: DiffMode;
  readonly label: string;
}

/**
 * Presentational review header showing PR identity, branches, draft state,
 * decision split button, Open in Browser link, and Unified/Split toggle.
 */
@Component({
  selector: "app-pr-header",
  imports: [
    DecisionButtonComponent,
    DraftBadgeComponent,
    DSW_ICON,
    ButtonDirective,
    ButtonGroupComponent,
    ButtonGroupItemComponent,
    DswTagComponent,
    MatTooltipModule,
    BareListDirective,
    FocusRingDirective,
    TruncateDirective,
    ...DSW_LAYOUT,
  ],
  template: `
    <div class="pr-header" dswSplit gap="card">
      <div dswStack gap="line">
        <div dswCluster nowrap gap="label">
          <span class="pr-id" i18n="@@review.header.prId"
            >PR #{{ pullRequest().id }}</span
          >
          <span class="sep" aria-hidden="true">·</span>
          <h1 class="title" dswTruncate [title]="pullRequest().title">
            {{ pullRequest().title }}
          </h1>
          @if (pullRequest().draft) {
            <app-draft-badge />
          }
        </div>
        <div class="line2" dswCluster nowrap gap="label">
          <dsw-tag>{{ pullRequest().repo }}</dsw-tag>
          <span class="sep" aria-hidden="true">·</span>
          <span class="author" dswTruncate>{{
            pullRequest().author.displayName
          }}</span>
          <span class="sep" aria-hidden="true">·</span>
          <span class="branches" dswTruncate
            >{{ pullRequest().target }} ← {{ pullRequest().source }}</span
          >
          @if (reviewerChips().length > 0) {
            <span class="sep" aria-hidden="true">·</span>
            <ul
              class="reviewers"
              dswBareList
              dswCluster
              nowrap
              gap="label"
              [attr.aria-label]="reviewersText()"
            >
              @for (chip of reviewerChips(); track chip.key) {
                <li
                  class="reviewer"
                  dswCluster
                  nowrap
                  gap="line"
                  dswFocusRing
                  inset
                  [class.required]="chip.required"
                  [class]="chip.tone"
                  tabindex="0"
                  [matTooltip]="chip.tip"
                  [attr.aria-label]="chip.aria"
                >
                  <svg appIcon class="vote" [name]="chip.icon" size="xs"></svg
                  ><span dswTruncate>{{ chip.name }}</span>
                </li>
              }
            </ul>
          }
        </div>
      </div>

      <div dswCluster justify="end" gap="label">
        @if (canDecide() && decisionOptions().length > 0) {
          <app-decision-button
            [decision]="activeDecision()"
            [decisionOptions]="decisionOptions()"
            [pending]="decisionPending()"
            [error]="decisionError()"
            [tokenUrl]="decisionTokenUrl()"
            (decide)="decide.emit($event)"
            (retry)="decisionRetry.emit()"
          />
        }

        @if (safeUrl(); as url) {
          <a
            dswButton="quiet"
            icon
            class="open-link"
            [href]="url"
            [attr.aria-label]="openLabel()"
            [matTooltip]="openLabel()"
            (click)="onOpenLink($event, url)"
          >
            <svg appIcon name="external-link"></svg>
          </a>
        }

        <dsw-button-group
          class="mode-toggle"
          [value]="mode()"
          (valueChange)="selectModeValue($event)"
          i18n-aria-label="@@review.header.modeLabel"
          aria-label="Diff layout"
        >
          @for (option of modeOptions; track option.id) {
            <button
              dswButtonGroupItem
              type="button"
              class="mode-btn"
              [value]="option.id"
            >
              {{ option.label }}
            </button>
          }
        </dsw-button-group>
      </div>
    </div>
  `,
  styleUrl: "./pr-header.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrHeaderComponent {
  readonly pullRequest = input.required<PullRequestDetailResponse>();
  readonly decisionOptions = input<readonly ReviewDecision[]>([]);
  readonly decision = input<ReviewDecision | undefined>(undefined);
  readonly decisionPending = input(false);
  readonly decisionError = input<string | undefined>(undefined);
  readonly decisionTokenUrl = input<string | undefined>(undefined);
  readonly canDecide = input(true);
  readonly mode = input<DiffMode>(DiffMode.Split);

  readonly decide = output<ReviewDecision>();
  readonly decisionRetry = output();
  readonly modeChange = output<DiffMode>();

  protected readonly modeOptions: readonly ModeOption[] = [
    {
      id: DiffMode.Unified,
      label: $localize`:@@review.header.mode.unified:Unified`,
    },
    {
      id: DiffMode.Split,
      label: $localize`:@@review.header.mode.split:Split`,
    },
  ];

  protected readonly activeDecision = computed(
    () => this.decision() ?? this.pullRequest().myDecision,
  );
  protected readonly reviewerChips = computed<readonly ReviewerChip[]>(() =>
    orderReviewers(this.pullRequest().reviewers).map(toChip),
  );
  protected readonly reviewersText = computed(() =>
    this.reviewerChips()
      .map((chip) => chip.text)
      .join("; "),
  );
  protected readonly safeUrl = computed(() =>
    safeHttpUrl(this.pullRequest().url),
  );
  protected readonly openLabel = computed(() => {
    const id = this.pullRequest().id;
    return $localize`:@@review.open.label:Open pull request #${id}:id: in browser`;
  });

  /** Sends the link to the system browser. */
  protected onOpenLink(event: Event, url: string): void {
    event.preventDefault();
    openExternalUrl(url);
  }

  protected selectModeValue(value: string | readonly string[] | null): void {
    const next =
      value === DiffMode.Unified
        ? DiffMode.Unified
        : value === DiffMode.Split
          ? DiffMode.Split
          : undefined;
    if (next === undefined || next === this.mode()) {
      return;
    }
    this.modeChange.emit(next);
  }
}
