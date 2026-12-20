import {
  matchLines,
  placeAnchor,
  placeOnMissingSide,
  splitLines,
} from "./anchor-placement";
import { AnchorSide, OutdatedReason, PlacementKind } from "./thread-anchoring";

const at = (startLine: number, endLine = startLine) => ({
  side: AnchorSide.Right,
  startLine,
  endLine,
});

describe("splitLines", () => {
  it("splits LF, CRLF and CR and drops the final terminator", () => {
    expect(splitLines("a\r\nb\rc\n")).toEqual(["a", "b", "c"]);
    expect(splitLines("")).toEqual([]);
    expect(splitLines("a")).toEqual(["a"]);
  });
});

describe("matchLines", () => {
  it("matches unchanged lines around an edit", () => {
    expect(matchLines(["a", "b", "c"], ["a", "x", "c"])).toEqual([0, -1, 2]);
  });

  it("treats a part past the size cap as rewritten", () => {
    const old = Array.from({ length: 2100 }, (_, i) => `o${i}`);
    const next = Array.from({ length: 2100 }, (_, i) => `n${i}`);
    expect(matchLines(old, next).every((i) => i === -1)).toBe(true);
  });

  it("finds matches inside a changed middle", () => {
    expect(
      matchLines(["a", "x", "y", "b", "z"], ["a", "y", "q", "b", "z"]),
    ).toEqual([0, -1, 1, 3, 4]);
  });
});

describe("placeAnchor", () => {
  it("keeps an unchanged anchor", () => {
    const p = placeAnchor(at(2), "a\nb\nc", "a\nb\nc");
    expect(p).toEqual({ kind: PlacementKind.Placed, anchor: at(2) });
  });

  it("moves an intact anchor with its lines", () => {
    const p = placeAnchor(at(2, 3), "a\nb\nc\nd", "x\ny\na\nb\nc\nd");
    expect(p).toEqual({ kind: PlacementKind.Placed, anchor: at(4, 5) });
  });

  it("flags an edited line outdated at its best-known position", () => {
    const p = placeAnchor(at(2), "a\nb\nc", "a\nB\nc");
    expect(p).toEqual({
      kind: PlacementKind.Outdated,
      anchor: at(2),
      reason: OutdatedReason.Edited,
    });
  });

  it("flags a removed line as deleted", () => {
    const p = placeAnchor(at(2), "a\nb\nc", "a\nc");
    expect(p.kind).toBe(PlacementKind.Outdated);
    if (p.kind === PlacementKind.Outdated) {
      expect(p.reason).toBe(OutdatedReason.Deleted);
    }
  });

  it("is outdated when the range lies outside the old content", () => {
    const p = placeAnchor(at(9), "a", "a");
    expect(p.kind).toBe(PlacementKind.Outdated);
  });

  it("clamps a best-known position to an emptied file", () => {
    const p = placeAnchor(at(1), "a", "");
    expect(p).toEqual({
      kind: PlacementKind.Outdated,
      anchor: at(1),
      reason: OutdatedReason.Deleted,
    });
  });
});

describe("placeOnMissingSide", () => {
  it("is outdated and deleted at line 1", () => {
    expect(placeOnMissingSide(at(5))).toEqual({
      kind: PlacementKind.Outdated,
      anchor: at(1),
      reason: OutdatedReason.Deleted,
    });
  });
});
