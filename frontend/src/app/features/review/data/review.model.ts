import uFuzzy from "@leeoniya/ufuzzy";

/** Quick filter of the inbox list. */
export enum QuickFilter {
  All = "all",
  Mine = "mine",
}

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

/** Age of an ISO instant, in the largest whole unit, as a negative relative value ("5 minutes ago"). */
export function ageLabel(
  updatedAt: string,
  now: number,
  locale: string,
): string {
  const minutes = Math.max(
    0,
    Math.floor((now - Date.parse(updatedAt)) / 60_000),
  );
  const format = new Intl.RelativeTimeFormat(locale, {
    numeric: "auto",
    style: "narrow",
  });
  if (minutes < 60) {
    return format.format(-minutes, "minute");
  }
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? format.format(-hours, "hour")
    : format.format(-Math.floor(hours / 24), "day");
}
