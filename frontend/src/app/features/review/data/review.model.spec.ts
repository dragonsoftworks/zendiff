import { describe, expect, it } from "vitest";
import {
  PullRequestState,
  ReviewDecision,
  ageLabel,
  filterPullRequests,
  parsePullRequestFilter,
  setRepoFilter,
  summarizeReviewers,
  updatedLabel,
  type PullRequest,
} from "./review.model";
import { makeReviewer } from "./review-page.testing";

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
    expect(filterPullRequests(prs, "  ")).toBe(prs);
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

describe("parsePullRequestFilter", () => {
  it("extracts repo and author qualifiers case-insensitively and folds diacritics", () => {
    expect(parsePullRequestFilter("REPO:API author:José fix login")).toEqual({
      text: "fix login",
      repos: ["api"],
      authors: ["jose"],
    });
  });

  it("parses quoted values with spaces, unclosed quotes and escaped quotes", () => {
    expect(
      parsePullRequestFilter('author:"Dana Dev" repo:"web app" cache'),
    ).toEqual({
      text: "cache",
      repos: ["web app"],
      authors: ["dana dev"],
    });
    expect(parsePullRequestFilter('author:"Dana Dev')).toEqual({
      text: "",
      repos: [],
      authors: ["dana dev"],
    });
    expect(parsePullRequestFilter('author:"Dana \\"D\\" Dev"')).toEqual({
      text: "",
      repos: [],
      authors: ['dana "d" dev'],
    });
  });

  it("treats unknown qualifiers as free words and ignores empty known qualifiers", () => {
    expect(
      parsePullRequestFilter('foo:bar baz:"one two" repo: author:""'),
    ).toEqual({
      text: 'foo:bar baz:"one two"',
      repos: [],
      authors: [],
    });
  });
});

describe("setRepoFilter", () => {
  it("sets, replaces, quotes and preserves other filter text", () => {
    expect(setRepoFilter("", "api")).toBe("repo:api");
    expect(setRepoFilter("login", "api")).toBe("login repo:api");
    expect(setRepoFilter("repo:web login", "api")).toBe("repo:api login");
    expect(
      setRepoFilter('author:"Dana Dev" repo:"old repo" fix', "my api"),
    ).toBe('author:"Dana Dev" repo:"my api" fix');
    expect(setRepoFilter("REPO:one repo:two foo:three fix", "api")).toBe(
      "repo:api foo:three fix",
    );
    expect(setRepoFilter("repo: fix", "api")).toBe("repo:api fix");
    expect(setRepoFilter("", 'my "api"')).toBe('repo:"my \\"api\\""');
  });
});

const qualifierPrs = [
  pr({
    id: 1,
    title: "Fix login timeout",
    repo: "web-app",
    author: "José Dev",
    source: "fix/login",
  }),
  pr({
    id: 2,
    title: "Add login cache",
    repo: "api",
    author: "Dana Dev",
    source: "feat/cache",
  }),
  pr({
    id: 3,
    title: "Refactor auth",
    repo: "api-gateway",
    author: "Ben Ops",
    source: "refactor/auth",
  }),
  pr({
    id: 4,
    title: "foo:bar note",
    repo: "docs",
    author: "Dana Dev",
    source: "docs/foo",
  }),
];

describe("filterPullRequests qualifiers", () => {
  const prs = qualifierPrs;

  it("narrows repo and author by case- and diacritic-insensitive substring with no typo tolerance", () => {
    expect(filterPullRequests(prs, "repo:api").map((p) => p.id)).toEqual([
      2, 3,
    ]);
    expect(filterPullRequests(prs, "repo:aip")).toEqual([]);
    expect(filterPullRequests(prs, "author:jose").map((p) => p.id)).toEqual([
      1,
    ]);
    expect(
      filterPullRequests(prs, 'author:"Dana Dev"').map((p) => p.id),
    ).toEqual([2, 4]);
    expect(filterPullRequests(prs, "author:dnan")).toEqual([]);
  });

  it("preserves list order when only qualifiers are given", () => {
    expect(filterPullRequests(prs, "author:dev").map((p) => p.id)).toEqual([
      1, 2, 4,
    ]);
  });

  it("combines qualifiers and fuzzy words with AND logic and ranks passing rows", () => {
    expect(filterPullRequests(prs, "repo:api lgin").map((p) => p.id)).toEqual([
      2,
    ]);
    expect(
      filterPullRequests(prs, 'repo:api author:"Dana Dev"').map((p) => p.id),
    ).toEqual([2]);
    expect(filterPullRequests(prs, 'repo:web author:"Dana Dev"')).toEqual([]);
  });

  it("ranks fuzzily among passing rows when words are combined with qualifiers", () => {
    const ordered = [
      pr({ id: 10, title: "Update docs for login flow", repo: "api" }),
      pr({ id: 11, title: "Login", repo: "api" }),
      pr({ id: 12, title: "Login", repo: "web" }),
    ];
    expect(
      filterPullRequests(ordered, "repo:api login").map((p) => p.id),
    ).toEqual([11, 10]);
  });

  it("treats unknown foo: as a free word and ignores empty repo:", () => {
    expect(filterPullRequests(prs, "foo:bar").map((p) => p.id)).toEqual([4]);
    expect(filterPullRequests(prs, "repo:")).toBe(prs);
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
        makeReviewer({
          identity: who("a"),
          isRequired: true,
          decision: ReviewDecision.APPROVE,
        }),
        makeReviewer({
          identity: who("b"),
          decision: ReviewDecision.APPROVE_WITH_SUGGESTIONS,
        }),
        makeReviewer({
          identity: who("c"),
          isRequired: true,
          decision: ReviewDecision.WAIT,
        }),
        makeReviewer({ identity: who("d"), decision: ReviewDecision.REJECT }),
        makeReviewer({ identity: who("e"), decision: ReviewDecision.COMMENT }),
        makeReviewer({ identity: who("f"), decision: ReviewDecision.RESET }),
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
        makeReviewer({ identity: who("a"), decision: ReviewDecision.RESET }),
      ])?.label,
    ).toBe("1 reviewer");
    expect(
      summarizeReviewers([
        makeReviewer({ identity: who("a"), decision: ReviewDecision.RESET }),
        makeReviewer({
          identity: who("b"),
          isRequired: true,
          decision: ReviewDecision.COMMENT,
        }),
      ])?.label,
    ).toBe("2 reviewers, 1 required");
  });
});
