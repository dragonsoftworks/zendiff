import uFuzzy from "@leeoniya/ufuzzy";
import { formatCompactAge } from "../../../shared/util/relative-time";

/** Quick filter of the inbox list. */
export enum QuickFilter {
  All = "all",
  Mine = "mine",
}

export interface QuickFilterDef {
  readonly id: QuickFilter;
  readonly label: () => string;
  readonly predicate: (pr: PullRequest) => boolean;
}

/** Named predicates driving the inbox quick-filter control and counts. */
export const QUICK_FILTERS: readonly QuickFilterDef[] = [
  {
    id: QuickFilter.All,
    label: () => $localize`:@@review.quick.all.label:All`,
    predicate: () => true,
  },
  {
    id: QuickFilter.Mine,
    label: () => $localize`:@@review.quick.mine.label:Created by me`,
    predicate: (pr) => pr.mine,
  },
];

export interface PullRequest {
  readonly id: number;
  readonly title: string;
  readonly draft: boolean;
  readonly repo: string;
  readonly author: string;
  readonly target: string;
  readonly source: string;
  readonly comments: number;
  /** ISO-8601 instant, as the API sends it. */
  readonly updatedAt: string;
  readonly mine: boolean;
  readonly url: string;
}

/** A pull request as the inbox shows it: with its age already formatted. */
export interface PullRequestRow extends PullRequest {
  readonly age: string;
}

/** One fuzzy matcher for the whole app; uFuzzy holds no per-search state. */
const matcher = new uFuzzy({ intraMode: 1 });

/** How many needle terms uFuzzy permutes to match out of order (3! = 6 orders). */
const OUT_OF_ORDER_TERMS = 3;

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

function pick(
  prs: readonly PullRequest[],
  indexes: readonly number[],
): PullRequest[] {
  const out: PullRequest[] = [];
  for (const index of indexes) {
    const pr = prs[index];
    if (pr !== undefined) {
      out.push(pr);
    }
  }
  return out;
}

export function filterPullRequests(
  prs: readonly PullRequest[],
  text: string,
): PullRequest[] {
  const needle = text.trim();
  if (needle === "") {
    return [...prs];
  }
  const [idxs, , order] = matcher.search(
    haystacks(prs),
    needle,
    OUT_OF_ORDER_TERMS,
  );
  if (idxs === null) {
    return [];
  }
  const ranked =
    order === null
      ? idxs
      : order.flatMap((i) => {
          const index = idxs[i];
          return index === undefined ? [] : [index];
        });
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
