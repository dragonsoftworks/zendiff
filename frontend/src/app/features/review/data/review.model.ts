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

export function filterPullRequests(
  prs: readonly PullRequest[],
  text: string,
): PullRequest[] {
  const needle = text.trim().toLowerCase();
  return prs.filter(
    (pr) =>
      needle === "" ||
      `#${pr.id} ${pr.title} ${pr.repo} ${pr.author} ${pr.source}`
        .toLowerCase()
        .includes(needle),
  );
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
