import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { DiffMode } from "../../../shared/ui/diff-editor/diff-editor-view-zones";
import { PullRequestState } from "../data/review.facade";
import type {
  PullRequestDetailResponse,
  ReviewDecision,
} from "../data/review.facade";
import { ADO_DECISION_OPTIONS } from "./decision-button.testing";
import { PrHeaderComponent } from "./pr-header.component";

export const SAMPLE_PR_TIME = "2026-12-20T10:00:00.000Z";

export function makePrDetail(
  overrides: Partial<PullRequestDetailResponse> = {},
): PullRequestDetailResponse {
  return {
    id: 42,
    title: "Refactor diff header",
    description: "Adds review header controls.",
    draft: false,
    state: PullRequestState.OPEN,
    repositoryId: "repo-1",
    repo: "zendiff",
    author: { id: "u-1", displayName: "Alice Smith", isGroup: false },
    target: "main",
    source: "feat/header",
    commentCount: 2,
    reviewers: [],
    mine: false,
    createdAt: SAMPLE_PR_TIME,
    updatedAt: SAMPLE_PR_TIME,
    url: "https://dev.azure.com/org/proj/_git/zendiff/pullrequest/42",
    ...overrides,
  };
}

export interface PrHeaderOptions {
  pullRequest?: PullRequestDetailResponse;
  decisionOptions?: readonly ReviewDecision[];
  decision?: ReviewDecision | undefined;
  decisionPending?: boolean;
  decisionError?: string | undefined;
  canDecide?: boolean;
  canComment?: boolean;
  mode?: DiffMode;
}

export interface PrHeaderHarness {
  readonly fixture: ComponentFixture<PrHeaderComponent>;
  readonly root: HTMLElement;
  readonly decisions: ReviewDecision[];
  readonly retries: number[];
  readonly comments: number[];
  readonly modes: DiffMode[];
  modeButtons(): HTMLButtonElement[];
  setInputs(updates: Partial<PrHeaderOptions>): void;
}

function applyHeaderInputs(
  fixture: ComponentFixture<PrHeaderComponent>,
  options: PrHeaderOptions,
): void {
  const ref = fixture.componentRef;
  if (options.pullRequest !== undefined) {
    ref.setInput("pullRequest", options.pullRequest);
  }
  if (options.decisionOptions !== undefined) {
    ref.setInput("decisionOptions", options.decisionOptions);
  }
  if ("decision" in options) {
    ref.setInput("decision", options.decision);
  }
  if (options.decisionPending !== undefined) {
    ref.setInput("decisionPending", options.decisionPending);
  }
  if ("decisionError" in options) {
    ref.setInput("decisionError", options.decisionError);
  }
  if (options.canDecide !== undefined) {
    ref.setInput("canDecide", options.canDecide);
  }
  if (options.canComment !== undefined) {
    ref.setInput("canComment", options.canComment);
  }
  if (options.mode !== undefined) {
    ref.setInput("mode", options.mode);
  }
}

export function createPrHeader(options: PrHeaderOptions = {}): PrHeaderHarness {
  TestBed.configureTestingModule({});
  const fixture = TestBed.createComponent(PrHeaderComponent);
  applyHeaderInputs(fixture, {
    pullRequest: options.pullRequest ?? makePrDetail(),
    decisionOptions: options.decisionOptions ?? ADO_DECISION_OPTIONS,
    mode: options.mode ?? DiffMode.Split,
    ...options,
  });

  const decisions: ReviewDecision[] = [];
  const retries: number[] = [];
  const comments: number[] = [];
  const modes: DiffMode[] = [];
  fixture.componentInstance.decide.subscribe((d) => decisions.push(d));
  fixture.componentInstance.decisionRetry.subscribe(() => retries.push(1));
  fixture.componentInstance.comment.subscribe(() => comments.push(1));
  fixture.componentInstance.modeChange.subscribe((m) => modes.push(m));
  fixture.detectChanges();

  const root = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    root,
    decisions,
    retries,
    comments,
    modes,
    modeButtons: () =>
      Array.from(root.querySelectorAll<HTMLButtonElement>(".mode-btn")),
    setInputs(updates: Partial<PrHeaderOptions>) {
      applyHeaderInputs(fixture, updates);
      fixture.detectChanges();
    },
  };
}
