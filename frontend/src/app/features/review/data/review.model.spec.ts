import { describe, expect, it } from "vitest";
import { ageLabel, filterPullRequests, type PullRequest } from "./review.model";

function pr(over: Partial<PullRequest>): PullRequest {
  return {
    id: 1,
    title: "Fix login",
    draft: false,
    repo: "web",
    author: "Ann",
    target: "main",
    source: "fix/login",
    comments: 0,
    updatedAt: "2026-01-01T00:00:00Z",
    mine: false,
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

describe("ageLabel", () => {
  const start = Date.parse("2026-01-01T00:00:00Z");
  const iso = new Date(start).toISOString();

  it("formats minutes, hours and days for the locale", () => {
    expect(ageLabel(iso, start + 5 * 60_000, "en")).toBe("5m ago");
    expect(ageLabel(iso, start + 2 * 3_600_000, "en")).toBe("2h ago");
    expect(ageLabel(iso, start + 3 * 86_400_000, "en")).toBe("3d ago");
  });
});
