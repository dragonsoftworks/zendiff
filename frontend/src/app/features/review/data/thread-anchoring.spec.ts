import {
  AnchorSide,
  OutdatedReason,
  PlacementKind,
  mapThreadsToDiffEditor,
} from "./thread-anchoring";
import type { AnchoredThread } from "./thread-anchoring";

const SERVICE_FILE = "src/service.txt";

function makeEntry(
  overrides: Partial<AnchoredThread["thread"]> & {
    readonly threadId: string;
    readonly placement: AnchoredThread["placement"];
  },
): AnchoredThread {
  return {
    thread: {
      threadId: overrides.threadId,
      file: overrides.file ?? SERVICE_FILE,
      side: overrides.side ?? AnchorSide.Right,
      startLine: overrides.startLine ?? 1,
      endLine: overrides.endLine ?? overrides.startLine ?? 1,
      revision: overrides.revision ?? "rev1",
    },
    placement: overrides.placement,
  };
}

describe("mapThreadsToDiffEditor unchanged anchor", () => {
  it("maps an unchanged anchor onto the same modified line with placed state", () => {
    const entry = makeEntry({
      threadId: "t-unchanged",
      startLine: 2,
      endLine: 2,
      revision: "rev1",
      placement: {
        kind: PlacementKind.Placed,
        anchor: { side: AnchorSide.Right, startLine: 2, endLine: 2 },
      },
    });

    const result = mapThreadsToDiffEditor([entry], {
      filePath: SERVICE_FILE,
      modifiedLineCount: 14,
    });

    expect(result.original.decorations).toEqual([]);
    expect(result.modified.decorations).toHaveLength(1);
    expect(result.modified.decorations[0]?.range).toEqual({
      startLineNumber: 2,
      startColumn: 1,
      endLineNumber: 2,
      endColumn: 1,
    });
    expect(result.modified.decorations[0]?.options.isWholeLine).toBe(true);
    expect(result.modified.decorations[0]?.options.className).toBe(
      "zd-thread-line",
    );
    expect(result.modified.viewZones).toEqual([
      {
        threadId: "t-unchanged",
        side: AnchorSide.Right,
        afterLineNumber: 2,
        outdated: false,
        originalRevision: "rev1",
        originalStartLine: 2,
        originalEndLine: 2,
      },
    ]);
  });
});

describe("mapThreadsToDiffEditor shifted anchor", () => {
  it("maps a shifted multi-line anchor to its moved lines while keeping origin metadata", () => {
    const entry = makeEntry({
      threadId: "t-shifted",
      startLine: 6,
      endLine: 7,
      revision: "rev1",
      placement: {
        kind: PlacementKind.Placed,
        anchor: { side: AnchorSide.Right, startLine: 8, endLine: 9 },
      },
    });

    const result = mapThreadsToDiffEditor([entry], {
      filePath: SERVICE_FILE,
      modifiedLineCount: 14,
    });

    expect(result.modified.decorations[0]?.range).toEqual({
      startLineNumber: 8,
      startColumn: 1,
      endLineNumber: 9,
      endColumn: 1,
    });
    expect(result.modified.decorations[0]?.options.hoverMessage).toEqual({
      value: "Thread t-shifted (shifted from rev1 L6-7)",
    });
    expect(result.modified.viewZones).toEqual([
      {
        threadId: "t-shifted",
        side: AnchorSide.Right,
        afterLineNumber: 9,
        outdated: false,
        originalRevision: "rev1",
        originalStartLine: 6,
        originalEndLine: 7,
      },
    ]);
  });
});

describe("mapThreadsToDiffEditor deleted-line anchor", () => {
  it("flags a deleted-line anchor as outdated at its best-known line", () => {
    const entry = makeEntry({
      threadId: "t-deleted",
      startLine: 9,
      endLine: 9,
      revision: "rev1",
      placement: {
        kind: PlacementKind.Outdated,
        anchor: { side: AnchorSide.Right, startLine: 11, endLine: 11 },
        reason: OutdatedReason.Deleted,
      },
    });

    const result = mapThreadsToDiffEditor([entry], {
      filePath: SERVICE_FILE,
      modifiedLineCount: 13,
    });

    expect(result.modified.decorations[0]?.range.startLineNumber).toBe(11);
    expect(result.modified.decorations[0]?.options.className).toContain(
      "zd-thread-line-deleted",
    );
    expect(result.modified.decorations[0]?.options.hoverMessage).toEqual({
      value: "Thread t-deleted (outdated: deleted; originally rev1 L9)",
    });
    expect(result.modified.viewZones).toEqual([
      {
        threadId: "t-deleted",
        side: AnchorSide.Right,
        afterLineNumber: 11,
        outdated: true,
        outdatedReason: OutdatedReason.Deleted,
        originalRevision: "rev1",
        originalStartLine: 9,
        originalEndLine: 9,
      },
    ]);
  });
});

describe("mapThreadsToDiffEditor multi-revision anchor", () => {
  it("flags a multi-revision edited anchor as outdated at its final placed line", () => {
    const entry = makeEntry({
      threadId: "t-multirev",
      startLine: 11,
      endLine: 11,
      revision: "rev1",
      placement: {
        kind: PlacementKind.Outdated,
        anchor: { side: AnchorSide.Right, startLine: 13, endLine: 13 },
        reason: OutdatedReason.Edited,
      },
    });

    const result = mapThreadsToDiffEditor([entry], {
      filePath: SERVICE_FILE,
      modifiedLineCount: 14,
    });

    expect(result.modified.decorations[0]?.range.startLineNumber).toBe(13);
    expect(result.modified.decorations[0]?.options.className).toBe(
      "zd-thread-line zd-thread-line-outdated",
    );
    expect(result.modified.decorations[0]?.options.hoverMessage).toEqual({
      value: "Thread t-multirev (outdated: edited; originally rev1 L11)",
    });
    expect(result.modified.viewZones).toEqual([
      {
        threadId: "t-multirev",
        side: AnchorSide.Right,
        afterLineNumber: 13,
        outdated: true,
        outdatedReason: OutdatedReason.Edited,
        originalRevision: "rev1",
        originalStartLine: 11,
        originalEndLine: 11,
      },
    ]);
  });
});

describe("mapThreadsToDiffEditor routing and bounds", () => {
  it("routes left-side anchors to original, filters other files, and clamps to line counts", () => {
    const leftEntry = makeEntry({
      threadId: "t-left",
      side: AnchorSide.Left,
      startLine: 20,
      endLine: 22,
      placement: {
        kind: PlacementKind.Placed,
        anchor: { side: AnchorSide.Left, startLine: 20, endLine: 22 },
      },
    });
    const otherFile = makeEntry({
      threadId: "t-other",
      file: "src/other.txt",
      placement: {
        kind: PlacementKind.Placed,
        anchor: { side: AnchorSide.Right, startLine: 1, endLine: 1 },
      },
    });

    const result = mapThreadsToDiffEditor([leftEntry, otherFile], {
      filePath: SERVICE_FILE,
      originalLineCount: 5,
      modifiedLineCount: 5,
    });

    expect(result.modified.decorations).toEqual([]);
    expect(result.original.decorations).toHaveLength(1);
    expect(result.original.decorations[0]?.range).toEqual({
      startLineNumber: 5,
      startColumn: 1,
      endLineNumber: 5,
      endColumn: 1,
    });
    expect(result.original.viewZones[0]?.afterLineNumber).toBe(5);
  });

  it("anchors an emptied file view zone at line 0 and keeps decoration range valid", () => {
    const entry = makeEntry({
      threadId: "t-empty",
      startLine: 2,
      endLine: 3,
      placement: {
        kind: PlacementKind.Outdated,
        anchor: { side: AnchorSide.Right, startLine: 1, endLine: 1 },
        reason: OutdatedReason.Deleted,
      },
    });

    const result = mapThreadsToDiffEditor([entry], {
      modifiedLineCount: 0,
    });

    expect(result.modified.decorations[0]?.range.startLineNumber).toBe(1);
    expect(result.modified.viewZones[0]?.afterLineNumber).toBe(0);
  });
});
