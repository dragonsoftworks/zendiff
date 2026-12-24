import { describe, expect, it, vi } from "vitest";
import { PullRequestState, ReviewDecision } from "../../../api";
import type { PullRequestDetailResponse, Reviewer } from "../../../api";
import { AppError } from "../../../shared/util/app-error";
import { ChangeKind, FileClass } from "./changed-files";
import type { FileChange, FileGroup } from "./changed-files";
import {
  EntryKind,
  OVERVIEW,
  PR_DRAFT_KEY,
  activeThreadCounts,
  anchorOf,
  anchored,
  defaultEntry,
  fileDraftKey,
  flatten,
  hasOverview,
  isPrLevel,
  lineThreads,
  mapThread,
  nextAfter,
  orderReviewers,
  prefetchOrder,
  pendingComment,
  pendingThread,
  placedAt,
  replaceComment,
  replaceThread,
  replyDraftKey,
  reviewFooterSummary,
  sideOf,
  viewedMarks,
  withDecision,
  withEntry,
  withFailures,
} from "./review-page.model";
import { WriteKind } from "./review-writes";
import type { WriteFailure } from "./review-writes";
import { AnchorKind, Side, ThreadStatus } from "./threads";
import { PlacementKind } from "./thread-anchoring";
import {
  BASE_TIME_MS,
  makeAnchor,
  makeComment,
  makeIdentity,
  makeThread,
} from "./threads.testing";
import {
  change,
  lineThread,
  makeReviewer,
  reviewResponse,
} from "./review-page.testing";

const prThread = (id = "pr-1") =>
  makeThread({
    id,
    anchor: makeAnchor({ kind: AnchorKind.PULL_REQUEST }),
  });

const group = (id: FileClass, ...paths: string[]): FileGroup => ({
  id,
  files: paths.map((p) => change(p)),
});

const failure = (
  kind: WriteKind,
  subject: string,
  error = new AppError(500, "http.500", "boom"),
): WriteFailure => ({
  id: 1,
  kind,
  subject,
  error,
  retry: vi.fn(() => Promise.resolve(true)),
});

describe("draft keys", () => {
  it("builds file, reply and PR keys", () => {
    expect(fileDraftKey("a/b.ts", Side.LEFT, 4)).toBe("file:a/b.ts:LEFT:4");
    expect(replyDraftKey("t-9")).toBe("reply:t-9");
    expect(PR_DRAFT_KEY).toBe("pr");
  });
});

describe("isPrLevel / hasOverview / defaultEntry", () => {
  it("tells PR-level threads from line threads", () => {
    expect(isPrLevel(prThread())).toBe(true);
    expect(isPrLevel(lineThread("t", "a.ts", 1, "r1"))).toBe(false);
  });

  it("has an overview for a description or a PR-level thread", () => {
    expect(hasOverview("text", [])).toBe(true);
    expect(hasOverview("  \n ", [])).toBe(false);
    expect(hasOverview("", [prThread()])).toBe(true);
    expect(hasOverview("", [lineThread("t", "a.ts", 1, "r1")])).toBe(false);
  });

  it("selects the overview, else the first file, else the overview", () => {
    expect(defaultEntry(true, "a.ts")).toBe(OVERVIEW);
    expect(defaultEntry(false, "a.ts")).toEqual({
      kind: EntryKind.File,
      path: "a.ts",
    });
    expect(defaultEntry(false, undefined)).toBe(OVERVIEW);
  });
});

describe("flatten / nextAfter", () => {
  const groups = [
    group(FileClass.App, "a.ts", "b.ts"),
    group(FileClass.Test, "a.spec.ts"),
  ];

  it("prefetchOrder lists files after the current one, then those before", () => {
    expect(prefetchOrder(groups, "b.ts").map((f) => f.path)).toEqual([
      "a.spec.ts",
      "a.ts",
    ]);
    expect(prefetchOrder(groups, "nope.ts")).toEqual([]);
  });

  it("flattens group by group", () => {
    expect(flatten(groups).map((f) => f.path)).toEqual([
      "a.ts",
      "b.ts",
      "a.spec.ts",
    ]);
    expect(flatten([])).toEqual([]);
  });

  it("finds the next file across groups", () => {
    expect(nextAfter(groups, "a.ts")?.path).toBe("b.ts");
    expect(nextAfter(groups, "b.ts")?.path).toBe("a.spec.ts");
  });

  it("is undefined at the end or for an unknown path", () => {
    expect(nextAfter(groups, "a.spec.ts")).toBeUndefined();
    expect(nextAfter(groups, "nope.ts")).toBeUndefined();
  });
});

describe("viewedMarks", () => {
  it("maps listed paths to their current object id", () => {
    const files: FileChange[] = [
      change("a.ts"),
      change("b.ts"),
      change("gone.ts", { kind: ChangeKind.DELETE }),
    ];
    const marks = viewedMarks(files, ["a.ts", "gone.ts", "unknown.ts"]);
    expect([...marks]).toEqual([
      ["a.ts", "new-a.ts"],
      ["gone.ts", "old-gone.ts"],
    ]);
  });

  it("skips a listed file without a current object id", () => {
    const noId = change("a.ts");
    delete noId.newObjectId;
    expect(viewedMarks([noId], ["a.ts"]).size).toBe(0);
  });
});

describe("replaceThread / mapThread / replaceComment", () => {
  const t1 = makeThread({ id: "t1" });
  const t2 = makeThread({ id: "t2" });

  it("replaces, removes or ignores a thread by id", () => {
    const next = makeThread({ id: "t1", resolvable: false });
    expect(replaceThread([t1, t2], "t1", next)).toEqual([next, t2]);
    expect(replaceThread([t1, t2], "t1", undefined)).toEqual([t2]);
    expect(replaceThread([t1, t2], "zz", undefined)).toEqual([t1, t2]);
  });

  it("maps only the matching thread", () => {
    const out = mapThread([t1, t2], "t2", (t) => ({ ...t, pending: true }));
    expect(out[0]).toBe(t1);
    expect(out[1]?.pending).toBe(true);
    expect(mapThread([t1], "zz", vi.fn())).toEqual([t1]);
  });

  it("swaps or drops a comment", () => {
    const c1 = makeComment({ id: "c1" });
    const c2 = makeComment({ id: "c2" });
    const thread = makeThread({ comments: [c1, c2] });
    const next = makeComment({ id: "c2", body: "edited" });
    expect(replaceComment(thread, "c2", next).comments).toEqual([c1, next]);
    expect(replaceComment(thread, "c1", undefined).comments).toEqual([c2]);
    expect(replaceComment(thread, "zz", undefined).comments).toEqual([c1, c2]);
    expect(thread.comments).toEqual([c1, c2]);
  });
});

describe("lineThreads", () => {
  it("keeps line threads of the path with a side and a start line", () => {
    const keep = lineThread("keep", "a.ts", 3, "r1");
    const other = lineThread("other", "b.ts", 3, "r1");
    const file = makeThread({
      id: "file",
      anchor: makeAnchor({ kind: AnchorKind.FILE, path: "a.ts" }),
    });
    const noSide = makeThread({
      id: "noSide",
      anchor: makeAnchor({
        kind: AnchorKind.LINE,
        path: "a.ts",
        startLine: 2,
      }),
    });
    const noLine = makeThread({
      id: "noLine",
      anchor: makeAnchor({
        kind: AnchorKind.LINE,
        path: "a.ts",
        side: Side.LEFT,
      }),
    });
    const out = lineThreads(
      [keep, other, file, noSide, noLine, prThread()],
      "a.ts",
    );
    expect(out.map((t) => t.id)).toEqual(["keep"]);
  });
});

describe("sideOf / anchorOf / placedAt / anchored", () => {
  const left = makeThread({
    anchor: makeAnchor({
      kind: AnchorKind.LINE,
      path: "a.ts",
      side: Side.LEFT,
      startLine: 4,
      endLine: 6,
    }),
  });

  it("maps the side, defaulting to right", () => {
    expect(sideOf(left)).toBe(Side.LEFT);
    expect(sideOf(lineThread("t", "a.ts", 1, "r"))).toBe(Side.RIGHT);
    expect(sideOf(prThread())).toBe(Side.RIGHT);
  });

  it("reads the range, defaulting the start to 1 and the end to the start", () => {
    expect(anchorOf(left)).toEqual({
      side: Side.LEFT,
      startLine: 4,
      endLine: 6,
    });
    expect(anchorOf(prThread())).toEqual({
      side: Side.RIGHT,
      startLine: 1,
      endLine: 1,
    });
    const noEnd = makeThread({
      anchor: makeAnchor({
        kind: AnchorKind.LINE,
        startLine: 9,
        side: Side.RIGHT,
      }),
    });
    expect(anchorOf(noEnd).endLine).toBe(9);
  });

  it("places a thread at its own anchor", () => {
    expect(placedAt(left)).toEqual({
      kind: PlacementKind.Placed,
      anchor: { side: Side.LEFT, startLine: 4, endLine: 6 },
    });
  });

  it("pairs a thread with a placement and revision", () => {
    const placement = placedAt(left);
    const out = anchored(makeThread({ ...left, id: "t9" }), placement, "r2");
    expect(out.placement).toBe(placement);
    expect(out.thread).toEqual({
      threadId: "t9",
      file: "a.ts",
      side: Side.LEFT,
      startLine: 4,
      endLine: 6,
      revision: "r2",
    });
    expect(anchored(prThread(), placement, "r2").thread.file).toBe("");
  });
});

describe("withEntry", () => {
  it("sets a key without touching the source map", () => {
    const base = new Map([["a", "1"]]);
    const next = withEntry(base, "b", "2");
    expect([...next]).toEqual([
      ["a", "1"],
      ["b", "2"],
    ]);
    expect(base.size).toBe(1);
  });

  it("overwrites, and removes the key on a blank value", () => {
    const base = new Map([["a", "1"]]);
    expect(withEntry(base, "a", "9").get("a")).toBe("9");
    expect(withEntry(base, "a", "").has("a")).toBe(false);
    expect(withEntry(base, "zz", "").size).toBe(1);
    expect(base.get("a")).toBe("1");
  });
});

describe("withDecision", () => {
  const detail: PullRequestDetailResponse = reviewResponse().pullRequest;
  detail.id = 7;
  detail.title = "T";
  detail.myDecision = ReviewDecision.WAIT;

  it("sets, replaces or clears my decision", () => {
    expect(withDecision(detail, ReviewDecision.APPROVE)?.myDecision).toBe(
      ReviewDecision.APPROVE,
    );
    const cleared = withDecision(detail, undefined);
    expect(cleared).toBeDefined();
    expect(cleared && "myDecision" in cleared).toBe(false);
    expect(cleared?.id).toBe(7);
    expect(detail.myDecision).toBe(ReviewDecision.WAIT);
  });

  it("passes an absent pull request through", () => {
    expect(withDecision(undefined, ReviewDecision.APPROVE)).toBeUndefined();
  });
});

describe("pendingComment / pendingThread", () => {
  it("builds my comment stamped with the given time", () => {
    const c = pendingComment("c1", "hi", BASE_TIME_MS);
    expect(c).toMatchObject({
      id: "c1",
      body: "hi",
      system: false,
      createdAt: "2026-12-20T10:00:00.000Z",
      updatedAt: "2026-12-20T10:00:00.000Z",
    });
    expect(c.author.id).toBe("");
    expect(c.author.isGroup).toBe(false);
    expect("parentId" in c).toBe(false);
  });

  it("carries the parent id of a reply", () => {
    expect(pendingComment("c2", "re", BASE_TIME_MS, "c1").parentId).toBe("c1");
  });

  it("builds an open pending thread with one comment", () => {
    const anchor = {
      kind: AnchorKind.LINE,
      path: "a.ts",
      side: Side.RIGHT,
      startLine: 2,
      endLine: 2,
    };
    const t = pendingThread(
      "t1",
      { anchor, draftKey: "k", body: "text" },
      BASE_TIME_MS,
      "r2",
    );
    expect(t).toMatchObject({
      id: "t1",
      anchor,
      status: ThreadStatus.OPEN,
      resolvable: true,
      pending: true,
      revisionId: "r2",
      updatedAt: "2026-12-20T10:00:00.000Z",
    });
    expect(t.comments.map((c) => [c.id, c.body])).toEqual([
      ["t1:comment", "text"],
    ]);
  });

  it("omits the revision id when unknown", () => {
    const t = pendingThread(
      "t1",
      {
        anchor: makeAnchor({ kind: AnchorKind.PULL_REQUEST }),
        draftKey: "pr",
        body: "x",
      },
      BASE_TIME_MS,
      undefined,
    );
    expect("revisionId" in t).toBe(false);
  });
});

describe("withFailures", () => {
  const t1 = makeThread({ id: "t1" });
  const t2 = makeThread({ id: "t2" });

  it("returns a copy when nothing relevant failed", () => {
    const out = withFailures([t1, t2], [failure(WriteKind.Viewed, "t1")]);
    expect(out).toEqual([t1, t2]);
    expect(withFailures([t1], [])).toEqual([t1]);
  });

  it("puts the reason of a failed reply or status change on its thread", () => {
    const out = withFailures(
      [t1, t2],
      [
        failure(WriteKind.Reply, "t1", new AppError(500, "http.500", "boom")),
        failure(WriteKind.Decision, "t2"),
      ],
    );
    expect(out[0]?.error).toBeTypeOf("string");
    expect(out[0]?.error).not.toBe("");
    expect(out[1]).toBe(t2);
  });

  it("ignores a failure about another subject", () => {
    expect(withFailures([t1], [failure(WriteKind.Status, "other")])[0]).toBe(
      t1,
    );
  });
});

describe("activeThreadCounts", () => {
  it("counts open and pending threads per path", () => {
    const open = lineThread("a", "a.ts", 1, "r");
    const open2 = lineThread("b", "a.ts", 2, "r");
    const resolved = makeThread({
      id: "c",
      status: ThreadStatus.RESOLVED,
      anchor: makeAnchor({
        kind: AnchorKind.LINE,
        path: "a.ts",
        side: Side.RIGHT,
        startLine: 3,
      }),
    });
    const pendingResolved = makeThread({
      id: "d",
      status: ThreadStatus.WONT_FIX,
      pending: true,
      anchor: makeAnchor({ kind: AnchorKind.FILE, path: "b.ts" }),
    });
    const counts = activeThreadCounts([
      open,
      open2,
      resolved,
      pendingResolved,
      prThread(),
    ]);
    expect([...counts]).toEqual([
      ["a.ts", 2],
      ["b.ts", 1],
    ]);
  });

  it("is empty without threads", () => {
    expect(activeThreadCounts([]).size).toBe(0);
  });
});

describe("reviewFooterSummary", () => {
  const fmt = (
    state: PullRequestState,
    draft: boolean,
    active: number,
    resolved: number,
    locale = "en-US",
  ) => reviewFooterSummary({ state, draft }, { active, resolved }, locale);

  it("is empty without a pull request", () => {
    expect(
      reviewFooterSummary(undefined, { active: 2, resolved: 1 }, "en-US"),
    ).toBe("");
  });

  it("formats status with open and resolved thread counts", () => {
    expect(fmt(PullRequestState.OPEN, true, 3, 1)).toBe(
      "Draft · 3 open threads · 1 resolved",
    );
    expect(fmt(PullRequestState.OPEN, false, 1, 2)).toBe(
      "1 open thread · 2 resolved",
    );
  });

  it("omits the status of a plain open pull request", () => {
    expect(fmt(PullRequestState.OPEN, false, 2, 0)).not.toContain("Open ·");
    expect(fmt(PullRequestState.OPEN, false, 0, 0)).toBe("");
  });

  it("omits zero counts and formats merged, closed, and grouped counts", () => {
    expect(fmt(PullRequestState.OPEN, false, 0, 0)).toBe("");
    expect(fmt(PullRequestState.OPEN, true, 0, 2)).toBe("Draft · 2 resolved");
    expect(fmt(PullRequestState.MERGED, false, 0, 0)).toBe("Merged");
    expect(fmt(PullRequestState.CLOSED, true, 1, 0)).toBe(
      "Closed · 1 open thread",
    );
    expect(fmt(PullRequestState.OPEN, false, 1234, 0)).toBe(
      "1,234 open threads",
    );
  });
});

describe("orderReviewers", () => {
  const r = (
    name: string,
    decision: ReviewDecision,
    isRequired?: boolean,
  ): Reviewer =>
    makeReviewer({
      identity: makeIdentity({ id: name, displayName: name }),
      decision,
      ...(isRequired === undefined ? {} : { isRequired }),
    });

  it("puts required first, then reject, wait, suggestions, approve, none, then name", () => {
    const ordered = orderReviewers([
      r("Zed", ReviewDecision.APPROVE),
      r("Amy", ReviewDecision.RESET),
      r("Bo", ReviewDecision.APPROVE),
      r("Cat", ReviewDecision.REJECT),
      r("Dan", ReviewDecision.WAIT),
      r("Eve", ReviewDecision.APPROVE_WITH_SUGGESTIONS),
      r("Fay", ReviewDecision.RESET, true),
    ]);

    expect(ordered.map((x) => x.identity.displayName)).toEqual([
      "Fay",
      "Cat",
      "Dan",
      "Eve",
      "Bo",
      "Zed",
      "Amy",
    ]);
  });
});
