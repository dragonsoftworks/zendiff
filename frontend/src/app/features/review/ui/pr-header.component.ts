import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { DiffMode } from "../../../shared/ui/diff-editor/diff-editor-view-zones";
import { IconComponent } from "../../../shared/ui/icon/icon.component";
import { safeHttpUrl } from "../../../shared/util/app-error";
import type {
  PullRequestDetailResponse,
  ReviewDecision,
} from "../data/review.facade";
import { DecisionButtonComponent } from "./decision-button.component";

interface ModeOption {
  readonly id: DiffMode;
  readonly label: string;
}

/**
 * Presentational review header showing PR identity, branches, draft state,
 * decision split button, PR-level Comment action, Open in Browser link, and Unified/Split toggle.
 */
@Component({
  selector: "app-pr-header",
  imports: [DecisionButtonComponent, IconComponent, MatButtonModule],
  template: `
    <div class="pr-header">
      <div class="info">
        <div class="line1">
          <span class="pr-id" i18n="@@review.header.prId"
            >PR #{{ pullRequest().id }}</span
          >
          <span class="sep" aria-hidden="true">·</span>
          <span class="title" [title]="pullRequest().title">{{
            pullRequest().title
          }}</span>
          @if (pullRequest().draft) {
            <span class="badge draft" i18n="@@review.draft">Draft</span>
          }
        </div>
        <div class="line2">
          <span class="author-repo" i18n="@@review.header.meta"
            >by {{ pullRequest().author.displayName }} (<span class="repo">{{
              pullRequest().repo
            }}</span
            >)</span
          >
          <span class="sep" aria-hidden="true">·</span>
          <span class="branches"
            >{{ pullRequest().target }} ← {{ pullRequest().source }}</span
          >
        </div>
      </div>

      <div class="actions">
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

        @if (canComment()) {
          <button
            mat-stroked-button
            type="button"
            class="comment-btn"
            (click)="comment.emit()"
          >
            <svg appIcon name="message-square" [size]="14"></svg>
            <span i18n="@@review.header.comment">Comment</span>
          </button>
        }

        @if (safeUrl(); as url) {
          <a
            mat-icon-button
            class="open-link"
            [href]="url"
            [attr.aria-label]="openLabel()"
            [title]="openLabel()"
          >
            <svg appIcon name="external-link" [size]="16"></svg>
          </a>
        }

        <div
          class="mode-toggle"
          role="group"
          i18n-aria-label="@@review.header.modeLabel"
          aria-label="Diff layout"
        >
          @for (option of modeOptions; track option.id) {
            <button
              type="button"
              class="mode-btn"
              [class.active]="mode() === option.id"
              [attr.aria-pressed]="mode() === option.id"
              (click)="selectMode(option.id)"
            >
              {{ option.label }}
            </button>
          }
        </div>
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
  readonly canComment = input(true);
  readonly mode = input<DiffMode>(DiffMode.Split);

  readonly decide = output<ReviewDecision>();
  readonly decisionRetry = output<void>();
  readonly comment = output<void>();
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
  protected readonly safeUrl = computed(() =>
    safeHttpUrl(this.pullRequest().url),
  );
  protected readonly openLabel = computed(() => {
    const id = this.pullRequest().id;
    return $localize`:@@review.open.label:Open pull request #${id}:id: in browser`;
  });

  protected selectMode(next: DiffMode): void {
    if (next === this.mode()) {
      return;
    }
    this.modeChange.emit(next);
  }
}
