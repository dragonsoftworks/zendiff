import { describe, expect, it } from "vitest";
import {
  PullRequestState,
  ReviewDecision,
  ageLabel,
  filterPullRequests,
  summarizeReviewers,
  updatedLabel,
  type PullRequest,
} from "./review.model";

function pr(over: Partial<PullRequest>): PullRequest {
  return {
    id: 1,
    title: "Fix login",
    draft: false,
    state: PullRequestState.OPEN,
    repositoryId: "r1",
    repo: "web",
    author: "Ann",
    target: "main",
    source: "fix/login",
    comments: 0,
    reviewers: [],
    updatedAt: "2026-01-01T00:00:00Z",
    mine: false,
    awaitingMyVote: false,
    url: "https://example.test/1",
    ...over,
  };
}

describe("filterPullRequests", () => {
  const prs = [
    pr({ id: 1, repo: "web", target: "main" }),
    pr({
      id: 2,
      title: "Add cache",
      repo: "api",
      author: "Ben",
      target: "release/1",
      source: "feat/cache",
      mine: true,
    }),
  ];

  it("matches a substring case-insensitively", () => {
    expect(filterPullRequests(prs, "CACHE").map((p) => p.id)).toEqual([2]);
  });

  it("returns everything in original order for blank text", () => {
    expect(filterPullRequests(prs, "  ").map((p) => p.id)).toEqual([1, 2]);
  });

  it("matches a typo out of order", () => {
    expect(filterPullRequests(prs, "lgin fix").map((p) => p.id)).toEqual([1]);
  });

  it("matches by PR id", () => {
    expect(filterPullRequests(prs, "#2").map((p) => p.id)).toEqual([2]);
  });

  it("matches by repository", () => {
    expect(filterPullRequests(prs, "api").map((p) => p.id)).toEqual([2]);
  });

  it("matches by author", () => {
    expect(filterPullRequests(prs, "ben").map((p) => p.id)).toEqual([2]);
  });

  it("matches by source branch", () => {
    expect(filterPullRequests(prs, "feat/cache").map((p) => p.id)).toEqual([2]);
  });

  it("matches by target branch", () => {
    expect(filterPullRequests(prs, "release/1").map((p) => p.id)).toEqual([2]);
  });

  it("returns nothing when nothing matches", () => {
    expect(filterPullRequests(prs, "zzzz")).toEqual([]);
  });

  it("filters 1,000 PRs deterministically", () => {
    const many = Array.from({ length: 1000 }, (_, i) =>
      pr({
        id: i + 1,
        title: `Fix issue ${i + 1}`,
        author: `user${i + 1}`,
        source: `fix/issue-${i + 1}`,
      }),
    );
    expect(filterPullRequests(many, "fix")).toHaveLength(1000);
    expect(filterPullRequests(many, "fix")).toHaveLength(1000);
  });
});

describe("malformed timestamps", () => {
  it("yield empty labels instead of throwing", () => {
    expect(
      ageLabel("not-a-date", Date.parse("2026-01-01T00:00:00Z"), "en"),
    ).toBe("");
    expect(
      updatedLabel("not-a-date", Date.parse("2026-01-01T00:00:00Z"), "en"),
    ).toBe("");
  });
});

describe("ageLabel", () => {
  const start = Date.parse("2026-01-01T00:00:00Z");
  const iso = new Date(start).toISOString();

  it("formats compact ages for the locale", () => {
    expect(ageLabel(iso, start + 5 * 60_000, "en")).toBe("5m");
    expect(ageLabel(iso, start + 2 * 3_600_000, "en")).toBe("2h");
    expect(ageLabel(iso, start + 3 * 86_400_000, "en")).toBe("3d");
  });

  it("formats relative updated labels for the locale", () => {
    expect(updatedLabel(iso, start + 2 * 3_600_000, "en")).toBe(
      "Updated 2h ago",
    );
  });
});

describe("summarizeReviewers", () => {
  const who = (id: string) => ({ id, displayName: id, isGroup: false });

  it("returns undefined when there are no reviewers", () => {
    expect(summarizeReviewers([])).toBeUndefined();
  });

  it("counts approve, wait and reject decisions and required reviewers", () => {
    expect(
      summarizeReviewers([
        {
          identity: who("a"),
          isRequired: true,
          decision: ReviewDecision.APPROVE,
        },
        {
          identity: who("b"),
          decision: ReviewDecision.APPROVE_WITH_SUGGESTIONS,
        },
        { identity: who("c"), isRequired: true, decision: ReviewDecision.WAIT },
        { identity: who("d"), decision: ReviewDecision.REJECT },
        { identity: who("e"), decision: ReviewDecision.COMMENT },
        { identity: who("f"), decision: ReviewDecision.RESET },
      ]),
    ).toEqual({
      total: 6,
      required: 2,
      approved: 2,
      waiting: 1,
      rejected: 1,
      label: "2 approved, 1 waiting, 1 rejected, 2 required",
    });
  });

  it("summarizes undecided reviewers as reviewer count", () => {
    expect(
      summarizeReviewers([
        { identity: who("a"), decision: ReviewDecision.RESET },
      ])?.label,
    ).toBe("1 reviewer");
    expect(
      summarizeReviewers([
        { identity: who("a"), decision: ReviewDecision.RESET },
        {
          identity: who("b"),
          isRequired: true,
          decision: ReviewDecision.COMMENT,
        },
      ])?.label,
    ).toBe("2 reviewers, 1 required");
  });
});
