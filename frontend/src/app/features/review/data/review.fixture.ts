import type { PullRequest } from "./review.model";

const REPOS = ["zendiff-web", "billing-core", "mobile-app", "infra", "docs"];
const AUTHORS = [
  "Ann Lee",
  "Bo Chen",
  "Carla Ruiz",
  "Dmitri Ivanov",
  "Eve Okoro",
];
const TOPICS = [
  "Add retry to sync job",
  "Fix flaky login test",
  "Refactor invoice totals",
  "Bump dependencies",
  "Improve cache eviction",
  "Handle empty diff",
  "Rename settings module",
  "Support dark mode in editor",
];

/** Deterministic fake inbox: 200 pull requests, newest first. */
export function fakePullRequests(now: number): PullRequest[] {
  return Array.from({ length: 200 }, (_, i) => {
    const id = 4200 - i * 3;
    const author = AUTHORS[i % AUTHORS.length] ?? "Ann Lee";
    return {
      id,
      title: TOPICS[i % TOPICS.length] ?? "Change",
      draft: i % 9 === 0,
      repo: REPOS[i % REPOS.length] ?? "infra",
      author,
      target: i % 7 === 0 ? "release/2.4" : "main",
      source: `feature/${id}-change`,
      comments: (i * 7) % 13,
      updatedAt: new Date(now - (i + 1) * 17 * 60_000).toISOString(),
      mine: i % 5 === 0,
      url: `https://dev.example.test/pullrequests/${id}`,
    };
  });
}
