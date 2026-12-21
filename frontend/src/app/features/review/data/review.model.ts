import { fuzzyRank } from "../../../shared/util/fuzzy";
import { PullRequestState, ReviewDecision } from "../../../api";
import type { PullRequestDetailResponse, Reviewer } from "../../../api";
import { myDecisionIcon } from "./my-decision";
import type { MyDecisionIcon } from "./my-decision";
import {
  formatCompactAge,
  formatRelativeTime,
} from "../../../shared/util/relative-time";

export { PullRequestState, ReviewDecision };
export type { PullRequestDetailResponse, Reviewer };

/** Quick filter of the inbox list. */
export enum QuickFilter {
  All = "all",
  Mine = "mine",
  AwaitingMe = "awaitingMe",
}

export interface QuickFilterDef {
  readonly id: QuickFilter;
  readonly label: () => string;
  readonly predicate: (pr: PullRequest) => boolean;
}

/** A quick filter with how many rows it keeps under the current text. */
export interface QuickFilterCount {
  readonly id: QuickFilter;
  readonly label: string;
  readonly count: number;
}

/** Named predicates driving the inbox quick-filter control and counts. */
export const QUICK_FILTERS: readonly QuickFilterDef[] = [
  {
    id: QuickFilter.All,
    label: () => $localize`:@@inbox.quick.all.label:All`,
    predicate: () => true,
  },
  {
    id: QuickFilter.Mine,
    label: () => $localize`:@@inbox.quick.mine.label:Created by me`,
    predicate: (pr) => pr.mine,
  },
  {
    id: QuickFilter.AwaitingMe,
    label: () =>
      $localize`:@@inbox.quick.awaitingMe.label:Requires my approval`,
    predicate: (pr) => pr.awaitingMyVote,
  },
];

export interface PullRequest {
  readonly id: number;
  readonly title: string;
  readonly draft: boolean;
  readonly state: PullRequestState;
  readonly repositoryId: string;
  readonly repo: string;
  readonly author: string;
  readonly target: string;
  readonly source: string;
  readonly comments: number;
  readonly reviewers: readonly Reviewer[];
  /** ISO-8601 instant, as the API sends it. */
  readonly updatedAt: string;
  readonly mine: boolean;
  /** True when the current user is a required reviewer by name and has not voted. */
  readonly awaitingMyVote: boolean;
  /** The current user's decision as a reviewer; absent when they have none. */
  readonly myDecision?: ReviewDecision | undefined;
  /** The provider's web page, only when it is a safe http(s) URL. */
  readonly url: string | undefined;
}

/** Compact decision counts and accessible summary for a PR's reviewers. */
export interface ReviewerSummary {
  readonly total: number;
  readonly required: number;
  readonly approved: number;
  readonly waiting: number;
  readonly rejected: number;
  readonly label: string;
}

/** A pull request as the inbox shows it: with its age and reviewer summary formatted. */
export interface PullRequestRow extends PullRequest {
  readonly age: string;
  readonly updatedLabel: string;
  readonly reviewerSummary: ReviewerSummary | undefined;
  readonly myDecisionLabel: string | undefined;
  readonly myDecisionIcon: MyDecisionIcon | undefined;
  /** DOM id of the row, for `aria-activedescendant`. */
  readonly rowId: string;
  /** Accessible name of the row's open-in-browser link. */
  readonly openLabel: string;
}

/** DOM id of an inbox row. */
export function pullRequestRowId(id: number): string {
  return `pr-row-${id}`;
}

/** Formats a pull request for the inbox once per load, so filtering keeps row identity. */
export function toPullRequestRow(
  pr: PullRequest,
  now: number,
  locale: string,
): PullRequestRow {
  return {
    ...pr,
    age: ageLabel(pr.updatedAt, now, locale),
    updatedLabel: updatedLabel(pr.updatedAt, now, locale),
    reviewerSummary: summarizeReviewers(pr.reviewers),
    myDecisionLabel: myDecisionLabel(pr.myDecision),
    myDecisionIcon: myDecisionIcon(pr.myDecision),
    rowId: pullRequestRowId(pr.id),
    openLabel: $localize`:@@review.open.label:Open pull request #${pr.id}:id: in browser`,
  };
}

/** True when both lists hold the same items in the same order. */
export function sameItems<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

/** Haystacks keyed by the source list, so they are built once per list, not per keystroke. */
const haystackCache = new WeakMap<readonly PullRequest[], string[]>();

function haystacks(prs: readonly PullRequest[]): string[] {
  let built = haystackCache.get(prs);
  if (built === undefined) {
    built = prs.map(
      (pr) =>
        `#${pr.id} ${pr.title} ${pr.repo} ${pr.author} ${pr.source} ${pr.target}`,
    );
    haystackCache.set(prs, built);
  }
  return built;
}

function pick<T>(prs: readonly T[], indexes: readonly number[]): T[] {
  const out: T[] = [];
  for (const index of indexes) {
    const pr = prs[index];
    if (pr !== undefined) {
      out.push(pr);
    }
  }
  return out;
}

/** Fuzzy-filters `prs` by `text`; blank text returns `prs` itself. */
export function filterPullRequests<T extends PullRequest>(
  prs: readonly T[],
  text: string,
): readonly T[] {
  const needle = text.trim();
  if (needle === "") {
    return prs;
  }
  const ranked = fuzzyRank(haystacks(prs), needle);
  if (ranked.length === 0) {
    return [];
  }
  return pick(prs, ranked);
}

/** Compact age of an ISO instant (`0m`, `5m`, `2h`, `3d`). */
export function ageLabel(
  updatedAt: string,
  now: number,
  locale: string,
): string {
  return formatCompactAge(Date.parse(updatedAt), now, locale);
}

/** Relative last-updated label for tooltips and assistive text (`Updated 2h ago`). */
export function updatedLabel(
  updatedAt: string,
  now: number,
  locale: string,
): string {
  const relative = formatRelativeTime(Date.parse(updatedAt), now, locale);
  if (relative === "") {
    return "";
  }
  return $localize`:@@inbox.updated:Updated ${relative}:age:`;
}

/** Accessible text of the current user's own decision on a pull request, or undefined without one. */
export function myDecisionLabel(
  decision: ReviewDecision | undefined,
): string | undefined {
  switch (decision) {
    case undefined:
    case ReviewDecision.RESET:
      return undefined;
    case ReviewDecision.APPROVE:
      return $localize`:@@inbox.mine.approve:You approved`;
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return $localize`:@@inbox.mine.approve-suggestions:You approved with suggestions`;
    case ReviewDecision.WAIT:
      return $localize`:@@inbox.mine.wait:You are waiting for the author`;
    case ReviewDecision.REJECT:
      return $localize`:@@inbox.mine.reject:You rejected`;
    case ReviewDecision.COMMENT:
      return $localize`:@@inbox.mine.comment:You commented`;
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

/** Summarizes reviewers and their current decisions for an inbox row. */
export function summarizeReviewers(
  reviewers: readonly Reviewer[],
): ReviewerSummary | undefined {
  if (reviewers.length === 0) {
    return undefined;
  }
  let approved = 0;
  let waiting = 0;
  let rejected = 0;
  let required = 0;
  for (const reviewer of reviewers) {
    if (reviewer.isRequired === true) {
      required += 1;
    }
    switch (reviewer.decision) {
      case ReviewDecision.APPROVE:
      case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
        approved += 1;
        break;
      case ReviewDecision.WAIT:
        waiting += 1;
        break;
      case ReviewDecision.REJECT:
        rejected += 1;
        break;
      case ReviewDecision.COMMENT:
      case ReviewDecision.RESET:
        break;
      default: {
        const exhaustive: never = reviewer.decision;
        return exhaustive;
      }
    }
  }
  const label = reviewerLabel({
    total: reviewers.length,
    required,
    approved,
    waiting,
    rejected,
  });
  return {
    total: reviewers.length,
    required,
    approved,
    waiting,
    rejected,
    label,
  };
}

function reviewerLabel(counts: {
  total: number;
  required: number;
  approved: number;
  waiting: number;
  rejected: number;
}): string {
  const parts: string[] = [];
  if (counts.approved > 0) {
    parts.push(
      $localize`:@@inbox.reviewers.approved:${counts.approved}:count: approved`,
    );
  }
  if (counts.waiting > 0) {
    parts.push(
      $localize`:@@inbox.reviewers.waiting:${counts.waiting}:count: waiting`,
    );
  }
  if (counts.rejected > 0) {
    parts.push(
      $localize`:@@inbox.reviewers.rejected:${counts.rejected}:count: rejected`,
    );
  }
  if (parts.length === 0) {
    parts.push(
      counts.total === 1
        ? $localize`:@@inbox.reviewers.one:1 reviewer`
        : $localize`:@@inbox.reviewers.many:${counts.total}:count: reviewers`,
    );
  }
  if (counts.required > 0) {
    parts.push(
      $localize`:@@inbox.reviewers.required:${counts.required}:count: required`,
    );
  }
  return parts.join(", ");
}
