/** The M1 spike corpus (formerly backend AnchoringTest and LineDiffTest), run on the one implementation. */
import { describe, expect, it } from "vitest";
import { matchLines, placeAnchor, splitLines } from "./anchor-placement";
import { Side } from "./threads";
import { OutdatedReason, PlacementKind } from "./thread-anchoring";
import type { Anchor, Placement } from "./thread-anchoring";

const BASE = "a\nb\nc\nd\ne\n";

const right = (startLine: number, endLine: number): Anchor => ({
  side: Side.RIGHT,
  startLine,
  endLine,
});
const placed = (start: number, end: number): Placement => ({
  kind: PlacementKind.Placed,
  anchor: right(start, end),
});
const outdated = (
  start: number,
  end: number,
  reason: OutdatedReason,
): Placement => ({
  kind: PlacementKind.Outdated,
  anchor: right(start, end),
  reason,
});

/** Composes placements across revisions; the first outdated reason is kept. */
function placeAcross(anchor: Anchor, revisions: readonly string[]): Placement {
  let result: Placement = { kind: PlacementKind.Placed, anchor };
  for (let i = 1; i < revisions.length; i++) {
    const step = placeAnchor(
      result.anchor,
      revisions[i - 1] ?? "",
      revisions[i] ?? "",
    );
    result =
      result.kind === PlacementKind.Outdated
        ? { ...step, kind: PlacementKind.Outdated, reason: result.reason }
        : step;
  }
  return result;
}

function numbered(count: number, editedLine: number): string {
  let out = "";
  for (let i = 1; i <= count; i++) {
    out += i === editedLine ? "edited\n" : i % 10 === 0 ? "}\n" : `line ${i}\n`;
  }
  return out;
}

const E = OutdatedReason.Edited;
const D = OutdatedReason.Deleted;

describe("anchor placement corpus: moves and deletes", () => {
  it("unchanged file keeps the anchor", () => {
    expect(placeAnchor(right(2, 3), BASE, BASE)).toEqual(placed(2, 3));
  });
  it("inserts above move the anchor down", () => {
    expect(placeAnchor(right(3, 3), BASE, "x\ny\na\nb\nc\nd\ne\n")).toEqual(
      placed(5, 5),
    );
  });
  it("deletes above move the anchor up", () => {
    expect(placeAnchor(right(4, 5), BASE, "c\nd\ne\n")).toEqual(placed(2, 3));
  });
  it("changes below leave the anchor", () => {
    expect(placeAnchor(right(2, 2), BASE, "a\nb\nc\nX\n")).toEqual(
      placed(2, 2),
    );
  });
  it("deleted line is outdated at the line that followed", () => {
    expect(placeAnchor(right(3, 3), BASE, "a\nb\nd\ne\n")).toEqual(
      outdated(3, 3, D),
    );
  });
  it("deleted last lines are outdated at the new last line", () => {
    expect(placeAnchor(right(4, 5), BASE, "a\nb\nc\n")).toEqual(
      outdated(3, 3, D),
    );
  });
  it("edited line is outdated at its replacement", () => {
    expect(placeAnchor(right(3, 3), BASE, "a\nb\nC!\nd\ne\n")).toEqual(
      outdated(3, 3, E),
    );
  });
  it("line replaced by two is outdated over both", () => {
    expect(placeAnchor(right(3, 3), BASE, "a\nb\nc1\nc2\nd\ne\n")).toEqual(
      outdated(3, 4, E),
    );
  });
  it("multi-line range partly edited is outdated", () => {
    expect(placeAnchor(right(2, 4), BASE, "a\nb\nC\nd\ne\n")).toEqual(
      outdated(2, 4, E),
    );
  });
  it("multi-line range partly deleted is edited", () => {
    expect(placeAnchor(right(2, 4), BASE, "a\nb\nd\ne\n")).toEqual(
      outdated(2, 3, E),
    );
  });
  it("line inserted inside the range is outdated", () => {
    expect(placeAnchor(right(2, 3), BASE, "a\nb\nnew\nc\nd\ne\n")).toEqual(
      outdated(2, 4, E),
    );
  });
  it("untouched multi-line range moves whole", () => {
    expect(placeAnchor(right(2, 4), BASE, "z\na\nb\nc\nd\n")).toEqual(
      placed(3, 5),
    );
  });
});

describe("anchor placement corpus: chains and empty files", () => {
  it("chain composes moves across revisions", () => {
    const revisions = [BASE, "x\n" + BASE, "x\nb\nc\nd\ne\nf\n"];
    expect(placeAcross(right(4, 4), revisions)).toEqual(placed(4, 4));
  });
  it("chain keeps the first outdated reason and follows later moves", () => {
    const revisions = [BASE, "a\nb\nd\ne\n", "top\na\nb\nd\nE\n"];
    expect(placeAcross(right(3, 3), revisions)).toEqual(outdated(4, 4, D));
  });
  it("chain outdates when a later revision edits", () => {
    const revisions = [BASE, "x\n" + BASE, "x\na\nb\nCC\nd\ne\n"];
    expect(placeAcross(right(3, 3), revisions)).toEqual(outdated(4, 4, E));
  });
  it("single revision chain is the anchor itself", () => {
    expect(placeAcross(right(1, 2), [BASE])).toEqual(placed(1, 2));
  });
  it("file emptied is deleted at line one", () => {
    expect(placeAnchor(right(2, 3), BASE, "")).toEqual(outdated(1, 1, D));
  });
  it("anchor on an empty file is outdated, not a throw (backend threw)", () => {
    expect(placeAnchor(right(1, 1), "", BASE).kind).toBe(
      PlacementKind.Outdated,
    );
  });
});

describe("anchor placement corpus: whitespace, lines and edges", () => {
  it("whitespace-only change is an edit", () => {
    expect(placeAnchor(right(3, 3), BASE, "a\nb\n  c\nd\ne\n")).toEqual(
      outdated(3, 3, E),
    );
    expect(placeAnchor(right(3, 3), BASE, "a\nb\nc \nd\ne\n")).toEqual(
      outdated(3, 3, E),
    );
  });
  it("line ending change is not an edit", () => {
    expect(placeAnchor(right(3, 3), BASE, "a\r\nb\r\nc\r\nd\r\ne\r\n")).toEqual(
      placed(3, 3),
    );
  });
  it("missing final newline does not add a line", () => {
    expect(splitLines("a\nb")).toEqual(["a", "b"]);
    expect(splitLines("a\nb\n")).toEqual(["a", "b"]);
    expect(splitLines("a\n\n")).toEqual(["a", ""]);
  });
});

describe("anchor placement corpus: sides and large files", () => {
  it("side is kept", () => {
    const left: Anchor = { side: Side.LEFT, startLine: 2, endLine: 2 };
    expect(placeAnchor(left, BASE, "x\n" + BASE).anchor).toEqual({
      side: Side.LEFT,
      startLine: 3,
      endLine: 3,
    });
  });
  it("repeated lines and scattered edits match the unchanged line", () => {
    const from = numbered(2000, -1);
    const to = "new\n" + numbered(2000, 1001).replace("line 1500\n", "");
    expect(placeAnchor(right(1200, 1200), from, to)).toEqual(
      placed(1201, 1201),
    );
    expect(placeAnchor(right(1001, 1001), from, to)).toEqual(
      outdated(1002, 1002, E),
    );
  });
  it("edit at line one is outdated", () => {
    expect(placeAnchor(right(1, 1), BASE, "A\nb\nc\nd\ne\n")).toEqual(
      outdated(1, 1, E),
    );
  });
  it("delete at line one is deleted at the new first line", () => {
    expect(placeAnchor(right(1, 1), BASE, "b\nc\nd\ne\n")).toEqual(
      outdated(1, 1, D),
    );
  });
  it("range to end of file edited is outdated to the end", () => {
    expect(placeAnchor(right(4, 5), BASE, "a\nb\nc\nD\nE\n")).toEqual(
      outdated(4, 5, E),
    );
  });
  it("deleted line with an edit above is edited at the edited line", () => {
    expect(placeAnchor(right(3, 3), BASE, "a\nB\nd\ne\n")).toEqual(
      outdated(2, 2, E),
    );
  });
  it("chain through an emptied file stays deleted", () => {
    expect(placeAcross(right(2, 3), [BASE, "", BASE])).toEqual(
      outdated(1, 1, D),
    );
  });
  it("only LF, CRLF and CR split lines", () => {
    expect(splitLines("a\fb\u2028c\u2029d\u000Be\u0085f\r\ng\rh\n")).toEqual([
      "a\fb\u2028c\u2029d\u000Be\u0085f",
      "g",
      "h",
    ]);
  });
});

describe("line match corpus", () => {
  function lcs(a: string[], b: string[]): number {
    let prev = new Array<number>(b.length + 1).fill(0);
    for (let i = 1; i <= a.length; i++) {
      const row = new Array<number>(b.length + 1).fill(0);
      for (let j = 1; j <= b.length; j++) {
        row[j] =
          a[i - 1] === b[j - 1]
            ? (prev[j - 1] ?? 0) + 1
            : Math.max(prev[j] ?? 0, row[j - 1] ?? 0);
      }
      prev = row;
    }
    return prev[b.length] ?? 0;
  }

  it("matches a longest common subsequence", () => {
    let seed = 7;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % n;
    };
    const lines = () =>
      Array.from({ length: rnd(12) }, () => String.fromCharCode(97 + rnd(3)));
    for (let run = 0; run < 2000; run++) {
      const from = lines();
      const to = lines();
      const map = matchLines(from, to);
      let matched = 0;
      let last = -1;
      map.forEach((at, i) => {
        if (at >= 0) {
          expect(at).toBeGreaterThan(last);
          expect(to[at]).toBe(from[i]);
          last = at;
          matched++;
        }
      });
      expect(matched).toBe(lcs(from, to));
    }
  });
});

describe("line match corpus: cell cap", () => {
  /** Replaces `side` lines above and below one unchanged line; the cap is on cells, not edits as on the backend. */
  const keepMatched = (side: number): boolean => {
    const from: string[] = [];
    const to: string[] = [];
    for (let i = 0; i < side; i++) {
      from.push(`old above ${i}`);
      to.push(`new above ${i}`);
    }
    from.push("keep");
    to.push("keep");
    for (let i = 0; i < side; i++) {
      from.push(`old below ${i}`);
      to.push(`new below ${i}`);
    }
    return matchLines(from, to)[side] === side;
  };

  it("matches the unchanged line just below the cell cap", () => {
    expect(keepMatched(999)).toBe(true);
  });

  it("does not match the unchanged line just past the cell cap", () => {
    expect(keepMatched(1001)).toBe(false);
  });
});
