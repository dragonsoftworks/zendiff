import { signal } from "@angular/core";
import { PullRequestState } from "./review.model";
import type { PullRequest } from "./review.model";

/** A pull request five minutes old at `now`, mine by default; override any field. */
export function pr(
  id: number,
  now: number,
  overrides: Partial<PullRequest> = {},
): PullRequest {
  return {
    id,
    title: `Change ${id}`,
    draft: false,
    state: PullRequestState.OPEN,
    repositoryId: "r1",
    repo: "web",
    author: "Ann",
    target: "main",
    source: `fix/${id}`,
    comments: 0,
    reviewers: [],
    updatedAt: new Date(now - 5 * 60_000).toISOString(),
    mine: true,
    awaitingMyVote: false,
    url: `https://example.test/${id}`,
    ...overrides,
  };
}

interface SwitcherOptions {
  activeId?: ReturnType<typeof signal<string | undefined>>;
  revision?: ReturnType<typeof signal<number>>;
  loading?: ReturnType<typeof signal<boolean>>;
  providerName?: string;
  activeConnection?: { id: string; name: string; active: boolean } | undefined;
}

/** A `ConnectionSwitcher` stand-in for the review data specs: active connection c1 "Acme" unless overridden. */
export function switcherStub(options: SwitcherOptions = {}) {
  return {
    activeId: options.activeId ?? signal<string | undefined>("c1"),
    activeName: signal("Acme"),
    activeProviderName: signal(options.providerName ?? ""),
    activeConnection: signal(
      "activeConnection" in options
        ? options.activeConnection
        : { id: "c1", name: "Acme", active: true },
    ),
    revision: options.revision ?? signal(0),
    loading: options.loading ?? signal(false),
  };
}
