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
    label: () => $localize`:@@review.inbox.quick.all.label:All`,
    predicate: () => true,
  },
  {
    id: QuickFilter.Mine,
    label: () => $localize`:@@review.inbox.quick.mine.label:Created by me`,
    predicate: (pr) => pr.mine,
  },
  {
    id: QuickFilter.AwaitingMe,
    label: () =>
      $localize`:@@review.inbox.quick.awaitingMe.label:Requires my approval`,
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
  /** Accessible name of the row's repo filter button. */
  readonly repoFilterLabel: string;
}

/** DOM id of an inbox row. */
function pullRequestRowId(id: number): string {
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
    repoFilterLabel: $localize`:@@review.inbox.repo.filter.label:Filter by repo ${pr.repo}:repo:`,
  };
}

/** True when both lists hold the same items in the same order. */
export function sameItems<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

enum QualifierKey {
  Repo = "repo",
  Author = "author",
}

/** Parsed inbox text filter: free words for fuzzy search plus exact field qualifiers. */
export interface ParsedPullRequestFilter {
  readonly text: string;
  readonly repos: readonly string[];
  readonly authors: readonly string[];
}

interface FilterToken {
  readonly raw: string;
  readonly qualifier?: QualifierKey;
  readonly value?: string;
}

const QUALIFIER_RE = /^(repo|author):([\s\S]*)$/i;

/** Case- and diacritic-folds text for substring qualifier matching. */
function foldText(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function unquoteValue(raw: string): string {
  if (!raw.startsWith('"')) {
    return raw;
  }
  const hasClosing =
    raw.length >= 2 && raw.endsWith('"') && !isEscaped(raw, raw.length - 1);
  const inner = hasClosing ? raw.slice(1, -1) : raw.slice(1);
  return inner.replace(/\\(["\\])/g, "$1");
}

function isEscaped(text: string, index: number): boolean {
  let backslashes = 0;
  for (let i = index - 1; i >= 0 && text[i] === "\\"; i -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function tokenizeFilter(input: string): FilterToken[] {
  const tokens: FilterToken[] = [];
  let i = 0;
  while (i < input.length) {
    while (i < input.length && /\s/.test(input[i] ?? "")) {
      i += 1;
    }
    if (i >= input.length) {
      break;
    }
    const start = i;
    let inQuotes = false;
    while (i < input.length) {
      const ch = input[i] ?? "";
      if (inQuotes && ch === "\\" && i + 1 < input.length) {
        i += 2;
        continue;
      }
      if (ch === '"') {
        inQuotes = !inQuotes;
        i += 1;
        continue;
      }
      if (!inQuotes && /\s/.test(ch)) {
        break;
      }
      i += 1;
    }
    const raw = input.slice(start, i);
    const match = QUALIFIER_RE.exec(raw);
    if (match === null) {
      tokens.push({ raw });
    } else {
      const qualifier =
        (match[1] ?? "").toLowerCase() === QualifierKey.Repo.toLowerCase()
          ? QualifierKey.Repo
          : QualifierKey.Author;
      const value = unquoteValue(match[2] ?? "");
      tokens.push({ raw, qualifier, value });
    }
  }
  return tokens;
}

function formatQualifier(key: QualifierKey, value: string): string {
  if (!/[\s"]/.test(value)) {
    return `${key}:${value}`;
  }
  const escaped = value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `${key}:"${escaped}"`;
}

/** Splits inbox filter text into fuzzy free words and `repo:`/`author:` substring qualifiers. */
export function parsePullRequestFilter(input: string): ParsedPullRequestFilter {
  const words: string[] = [];
  const repos: string[] = [];
  const authors: string[] = [];
  for (const token of tokenizeFilter(input)) {
    if (token.qualifier === QualifierKey.Repo) {
      const value = token.value ?? "";
      if (value.trim() !== "") {
        repos.push(foldText(value));
      }
    } else if (token.qualifier === QualifierKey.Author) {
      const value = token.value ?? "";
      if (value.trim() !== "") {
        authors.push(foldText(value));
      }
    } else {
      words.push(token.raw);
    }
  }
  return { text: words.join(" "), repos, authors };
}

/** Replaces any existing `repo:` term in `current` with `repo` (quoting spaces), preserving other text. */
export function setRepoFilter(current: string, repo: string): string {
  const term = formatQualifier(QualifierKey.Repo, repo);
  const out: string[] = [];
  let replaced = false;
  for (const token of tokenizeFilter(current)) {
    if (token.qualifier === QualifierKey.Repo) {
      if (!replaced) {
        out.push(term);
        replaced = true;
      }
    } else {
      out.push(token.raw);
    }
  }
  if (!replaced) {
    out.push(term);
  }
  return out.join(" ");
}

interface HaystackEntry {
  readonly lines: string[];
  readonly repos: string[];
  readonly authors: string[];
}

/** Haystacks keyed by the source list, so they are built once per list, not per keystroke. */
const haystackCache = new WeakMap<readonly PullRequest[], HaystackEntry>();

function haystacks(prs: readonly PullRequest[]): HaystackEntry {
  let built = haystackCache.get(prs);
  if (built === undefined) {
    built = {
      lines: prs.map(
        (pr) =>
          `#${pr.id} ${pr.title} ${pr.repo} ${pr.author} ${pr.source} ${pr.target}`,
      ),
      repos: prs.map((pr) => foldText(pr.repo)),
      authors: prs.map((pr) => foldText(pr.author)),
    };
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

/** Filters `prs` by `repo:`/`author:` qualifiers (AND, exact folded substring) and fuzzy free words. */
export function filterPullRequests<T extends PullRequest>(
  prs: readonly T[],
  text: string,
): readonly T[] {
  const parsed = parsePullRequestFilter(text);
  const hasQualifiers = parsed.repos.length > 0 || parsed.authors.length > 0;
  if (!hasQualifiers && parsed.text === "") {
    return prs;
  }
  const entries = haystacks(prs);
  if (!hasQualifiers) {
    const ranked = fuzzyRank(entries.lines, parsed.text);
    return ranked.length === 0 ? [] : pick(prs, ranked);
  }
  const passing: number[] = [];
  for (let i = 0; i < prs.length; i += 1) {
    const repo = entries.repos[i] ?? "";
    const author = entries.authors[i] ?? "";
    if (
      parsed.repos.every((q) => repo.includes(q)) &&
      parsed.authors.every((q) => author.includes(q))
    ) {
      passing.push(i);
    }
  }
  if (passing.length === 0) {
    return [];
  }
  if (parsed.text === "") {
    return pick(prs, passing);
  }
  const subset = passing.map((i) => entries.lines[i] ?? "");
  const ranked = fuzzyRank(subset, parsed.text);
  if (ranked.length === 0) {
    return [];
  }
  return pick(
    prs,
    ranked.flatMap((i) => {
      const original = passing[i];
      return original === undefined ? [] : [original];
    }),
  );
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
  return $localize`:@@review.inbox.updated:Updated ${relative}:age:`;
}

/** Accessible text of the current user's own decision on a pull request, or undefined without one. */
function myDecisionLabel(
  decision: ReviewDecision | undefined,
): string | undefined {
  switch (decision) {
    case undefined:
    case ReviewDecision.RESET:
      return undefined;
    case ReviewDecision.APPROVE:
      return $localize`:@@review.inbox.mine.approve:You approved`;
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return $localize`:@@review.inbox.mine.approve-suggestions:You approved with suggestions`;
    case ReviewDecision.WAIT:
      return $localize`:@@review.inbox.mine.wait:You are waiting for the author`;
    case ReviewDecision.REJECT:
      return $localize`:@@review.inbox.mine.reject:You rejected`;
    case ReviewDecision.COMMENT:
      return $localize`:@@review.inbox.mine.comment:You commented`;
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
      $localize`:@@review.inbox.reviewers.approved:${counts.approved}:count: approved`,
    );
  }
  if (counts.waiting > 0) {
    parts.push(
      $localize`:@@review.inbox.reviewers.waiting:${counts.waiting}:count: waiting`,
    );
  }
  if (counts.rejected > 0) {
    parts.push(
      $localize`:@@review.inbox.reviewers.rejected:${counts.rejected}:count: rejected`,
    );
  }
  if (parts.length === 0) {
    parts.push(
      counts.total === 1
        ? $localize`:@@review.inbox.reviewers.one:1 reviewer`
        : $localize`:@@review.inbox.reviewers.many:${counts.total}:count: reviewers`,
    );
  }
  if (counts.required > 0) {
    parts.push(
      $localize`:@@review.inbox.reviewers.required:${counts.required}:count: required`,
    );
  }
  return parts.join(", ");
}
