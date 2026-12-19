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
  const prs = [pr({ id: 1 }), pr({ id: 2, title: "Add cache", mine: true })];

  it("matches a substring case-insensitively", () => {
    expect(filterPullRequests(prs, "CACHE").map((p) => p.id)).toEqual([2]);
  });

  it("returns everything for blank text", () => {
    expect(filterPullRequests(prs, "  ")).toHaveLength(2);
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
