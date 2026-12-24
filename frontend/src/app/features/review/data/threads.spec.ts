import {
  AnchorKind,
  Side,
  ThreadScope,
  ThreadStatus,
  filterByScope,
  isResolved,
  isSystemThread,
  isThreadActive,
  isThreadResolved,
  orderComments,
  scopeCounts,
  sortThreads,
} from "./threads";
import { makeAnchor, makeComment, makeThread } from "./threads.testing";

describe("isResolved", () => {
  it("maps OPEN to false and RESOLVED/WONT_FIX to true", () => {
    expect(isResolved(ThreadStatus.OPEN)).toBe(false);
    expect(isResolved(ThreadStatus.RESOLVED)).toBe(true);
    expect(isResolved(ThreadStatus.WONT_FIX)).toBe(true);
  });
});

describe("scopeCounts and filterByScope", () => {
  const openThread = makeThread({ id: "open", status: ThreadStatus.OPEN });
  const resolvedThread = makeThread({
    id: "resolved",
    status: ThreadStatus.RESOLVED,
  });
  const wontFixThread = makeThread({
    id: "wont-fix",
    status: ThreadStatus.WONT_FIX,
  });
  const pendingOpen = makeThread({
    id: "pending-open",
    status: ThreadStatus.OPEN,
    pending: true,
  });
  const pendingResolve = makeThread({
    id: "pending-resolve",
    status: ThreadStatus.RESOLVED,
    pending: true,
  });
  const allThreads = [
    openThread,
    resolvedThread,
    wontFixThread,
    pendingOpen,
    pendingResolve,
  ];

  it("counts pending threads as active", () => {
    expect(scopeCounts(allThreads)).toEqual({
      active: 3,
      resolved: 2,
      all: 5,
    });
    expect(isThreadActive(pendingResolve)).toBe(true);
    expect(isThreadResolved(pendingResolve)).toBe(false);
  });

  it("filters by Active, Resolved, and All without mutating input", () => {
    const before = [...allThreads];
    expect(
      filterByScope(allThreads, ThreadScope.Active).map((t) => t.id),
    ).toEqual(["open", "pending-open", "pending-resolve"]);
    expect(
      filterByScope(allThreads, ThreadScope.Resolved).map((t) => t.id),
    ).toEqual(["resolved", "wont-fix"]);
    expect(filterByScope(allThreads, ThreadScope.All)).toEqual(allThreads);
    expect(allThreads).toEqual(before);
  });

  it("handles an empty thread list", () => {
    expect(scopeCounts([])).toEqual({ active: 0, resolved: 0, all: 0 });
    expect(filterByScope([], ThreadScope.Active)).toEqual([]);
    expect(filterByScope([], ThreadScope.Resolved)).toEqual([]);
    expect(filterByScope([], ThreadScope.All)).toEqual([]);
  });
});

describe("isSystemThread", () => {
  it("is true only when non-empty and every comment is a system event", () => {
    expect(
      isSystemThread(
        makeThread({
          resolvable: false,
          comments: [makeComment({ system: true })],
        }),
      ),
    ).toBe(true);
    expect(
      isSystemThread(
        makeThread({
          resolvable: false,
          comments: [
            makeComment({ id: "c1", system: true }),
            makeComment({ id: "c2", system: false }),
          ],
        }),
      ),
    ).toBe(false);
    expect(isSystemThread(makeThread({ comments: [] }))).toBe(false);
  });
});

function anchored(
  id: string,
  kind: AnchorKind,
  path: string | undefined,
  side: Side | undefined,
  line: number | undefined,
  updatedAt?: string,
) {
  return makeThread({
    id,
    ...(updatedAt === undefined ? {} : { updatedAt }),
    anchor: makeAnchor({
      kind,
      ...(path === undefined ? {} : { path }),
      ...(side === undefined ? {} : { side }),
      ...(line === undefined ? {} : { startLine: line, endLine: line }),
    }),
  });
}

describe("sortThreads", () => {
  it("places PR-level first, then file-level, then line-anchored by path and line", () => {
    const input = [
      anchored("line-b", AnchorKind.LINE, "b.ts", Side.RIGHT, 2),
      anchored("line-a-20", AnchorKind.LINE, "a.ts", Side.RIGHT, 20),
      anchored("line-a-5-right", AnchorKind.LINE, "a.ts", Side.RIGHT, 5),
      anchored(
        "pr-new",
        AnchorKind.PULL_REQUEST,
        undefined,
        undefined,
        undefined,
        "2026-12-20T11:00:00.000Z",
      ),
      anchored("file-a", AnchorKind.FILE, "a.ts", undefined, undefined),
      anchored("line-a-5-left", AnchorKind.LINE, "a.ts", Side.LEFT, 5),
      anchored(
        "pr-old",
        AnchorKind.PULL_REQUEST,
        undefined,
        undefined,
        undefined,
        "2026-12-20T09:00:00.000Z",
      ),
    ];

    expect(sortThreads(input).map((t) => t.id)).toEqual([
      "pr-old",
      "pr-new",
      "file-a",
      "line-a-5-left",
      "line-a-5-right",
      "line-a-20",
      "line-b",
    ]);
  });
});

describe("orderComments", () => {
  it("orders roots oldest-first and nests replies directly after their parent", () => {
    const comments = [
      makeComment({
        id: "reply-2",
        parentId: "root-1",
        createdAt: "2026-12-20T10:05:00.000Z",
      }),
      makeComment({
        id: "root-2",
        createdAt: "2026-12-20T10:02:00.000Z",
      }),
      makeComment({
        id: "root-1",
        createdAt: "2026-12-20T10:00:00.000Z",
      }),
      makeComment({
        id: "reply-1",
        parentId: "root-1",
        createdAt: "2026-12-20T10:01:00.000Z",
      }),
      makeComment({
        id: "nested",
        parentId: "reply-1",
        createdAt: "2026-12-20T10:01:30.000Z",
      }),
    ];

    const ordered = orderComments(comments);

    expect(
      ordered.map((o) => ({
        id: o.comment.id,
        isReply: o.isReply,
        depth: o.depth,
      })),
    ).toEqual([
      { id: "root-1", isReply: false, depth: 0 },
      { id: "reply-1", isReply: true, depth: 1 },
      { id: "nested", isReply: true, depth: 2 },
      { id: "reply-2", isReply: true, depth: 1 },
      { id: "root-2", isReply: false, depth: 0 },
    ]);
  });

  it("keeps orphan replies as roots instead of dropping them", () => {
    const ordered = orderComments([
      makeComment({ id: "orphan", parentId: "missing" }),
    ]);

    expect(ordered).toEqual([
      {
        comment: expect.objectContaining({ id: "orphan" }),
        isReply: false,
        depth: 0,
      },
    ]);
  });
});
