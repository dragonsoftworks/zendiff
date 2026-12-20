import {
  DiffDecorationKind,
  DiffSide,
} from "../../../shared/ui/diff-editor/diff-editor.component";
import {
  AnchorSide,
  OutdatedReason,
  PlacementKind,
} from "../data/thread-anchoring";
import type { AnchoredThread } from "../data/thread-anchoring";
import {
  COMPOSE_ZONE_ID,
  anchorSideOf,
  buildZones,
  diffSideOf,
  stepThread,
  threadOrder,
} from "./review-page.zones";

const entry = (
  threadId: string,
  side: AnchorSide,
  line: number,
  outdated = false,
): AnchoredThread => ({
  thread: {
    threadId,
    file: "a.ts",
    side,
    startLine: line,
    endLine: line,
    revision: "r1",
  },
  placement: outdated
    ? {
        kind: PlacementKind.Outdated,
        anchor: { side, startLine: line, endLine: line },
        reason: OutdatedReason.Edited,
      }
    : {
        kind: PlacementKind.Placed,
        anchor: { side, startLine: line, endLine: line },
      },
});

describe("buildZones", () => {
  it("makes a zone per thread on its side, clamped to the content, and flags outdated ones", () => {
    const { zones, outdated } = buildZones(
      [
        entry("t1", AnchorSide.Right, 2),
        entry("t2", AnchorSide.Left, 99, true),
      ],
      "a.ts",
      "x\ny\n",
      "a\nb\nc\n",
      undefined,
    );
    expect(zones).toEqual([
      { id: "t2", side: DiffSide.Original, afterLine: 2 },
      { id: "t1", side: DiffSide.Modified, afterLine: 2 },
    ]);
    expect([...outdated]).toEqual(["t2"]);
  });

  it("adds the composer zone after its end line", () => {
    const { zones } = buildZones([], "a.ts", "", "a\nb", {
      side: AnchorSide.Right,
      startLine: 1,
      endLine: 2,
    });
    expect(zones).toEqual([
      { id: COMPOSE_ZONE_ID, side: DiffSide.Modified, afterLine: 2 },
    ]);
  });

  it("maps sides both ways", () => {
    expect(anchorSideOf(diffSideOf(AnchorSide.Left))).toBe(AnchorSide.Left);
    expect(anchorSideOf(DiffSide.Modified)).toBe(AnchorSide.Right);
  });
});

describe("threadOrder and stepThread", () => {
  const zones = [
    { id: "b", side: DiffSide.Modified, afterLine: 5 },
    { id: "a", side: DiffSide.Original, afterLine: 5 },
    { id: COMPOSE_ZONE_ID, side: DiffSide.Modified, afterLine: 1 },
    { id: "c", side: DiffSide.Modified, afterLine: 2 },
  ];

  it("orders threads by line then side and leaves the composer out", () => {
    expect(threadOrder(zones)).toEqual(["c", "a", "b"]);
  });

  it("steps with wrap-around and starts at the ends when nothing is current", () => {
    const order = ["c", "a", "b"];
    expect(stepThread(order, undefined, 1)).toBe("c");
    expect(stepThread(order, undefined, -1)).toBe("b");
    expect(stepThread(order, "a", 1)).toBe("b");
    expect(stepThread(order, "b", 1)).toBe("c");
    expect(stepThread(order, "c", -1)).toBe("b");
    expect(stepThread(order, "gone", 1)).toBe("c");
    expect(stepThread([], "a", 1)).toBeUndefined();
  });

  it("builds a marker per thread with outdated ones flagged", () => {
    const { decorations } = buildZones(
      [entry("t1", AnchorSide.Right, 2), entry("t2", AnchorSide.Left, 1, true)],
      "a.ts",
      "x\ny\n",
      "a\nb\nc\n",
      undefined,
    );
    expect(decorations).toEqual([
      expect.objectContaining({
        id: "t2",
        side: DiffSide.Original,
        kind: DiffDecorationKind.Outdated,
      }),
      expect.objectContaining({
        id: "t1",
        side: DiffSide.Modified,
        startLine: 2,
        kind: DiffDecorationKind.Thread,
      }),
    ]);
  });
});
