import { ChangeKind } from "../../../api";
import type { FileContentResponse } from "../../../api";
import { recorded } from "../../../../testing/recorded.testing";
import reviewContent from "../../../../testing/recorded/reviewContent.json";
import {
  matchLines,
  placeAnchor,
  placeOnMissingSide,
  placeOutdatedThread,
  splitLines,
} from "./anchor-placement";
import type { ContentCache } from "./review-content";
import { ContentStatus } from "./review-page.model";
import { change } from "./review-page.testing";
import { AnchorKind, Side } from "./threads";
import { makeAnchor, makeThread } from "./threads.testing";
import { OutdatedReason, PlacementKind } from "./thread-anchoring";

const at = (startLine: number, endLine = startLine) => ({
  side: Side.RIGHT,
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

const revisions = [
  {
    id: "r1",
    ordinal: 1,
    baseSha: "b1",
    headSha: "h1",
    createdAt: "2026-12-20T09:00:00.000Z",
  },
];
const file = {
  path: "a.ts",
  kind: ChangeKind.MODIFY,
  oldObjectId: "o",
  newObjectId: "n",
};
const view = {
  path: "a.ts",
  key: "a.ts",
  status: ContentStatus.Ready,
  original: "",
  modified: "zero\none\ntwo",
  sizeBytes: 0,
  lineCount: 3,
};
const thread = (side: Side) =>
  makeThread({
    revisionId: "r1",
    anchor: makeAnchor({
      kind: AnchorKind.LINE,
      path: "a.ts",
      side,
      startLine: 1,
      endLine: 1,
    }),
  });
const content = (text: string): FileContentResponse => ({
  ...recorded<FileContentResponse>(reviewContent),
  text,
});
const cache = (load: () => Promise<FileContentResponse>): ContentCache => ({
  has: () => false,
  ready: () => false,
  load,
});

describe("placeOutdatedThread", () => {
  it("moves an intact anchor with its lines", async () => {
    const placement = await placeOutdatedThread(
      thread(Side.RIGHT),
      file,
      view,
      revisions,
      cache(() => Promise.resolve(content("one\ntwo"))),
    );
    expect(placement.kind).toBe(PlacementKind.Placed);
    expect(placement.anchor.startLine).toBe(2);
  });

  it("is Outdated when the old content cannot be fetched", async () => {
    const placement = await placeOutdatedThread(
      thread(Side.RIGHT),
      file,
      view,
      revisions,
      cache(() => Promise.reject(new Error("x"))),
    );
    expect(placement.kind).toBe(PlacementKind.Outdated);
  });

  it("places on the missing side of an added file", async () => {
    const load = vi.fn(() => Promise.resolve(content("x")));
    const placement = await placeOutdatedThread(
      thread(Side.LEFT),
      change("a.ts", {
        kind: ChangeKind.ADD,
        oldObjectId: "o",
        newObjectId: "n",
      }),
      view,
      revisions,
      cache(load),
    );
    expect(placement.kind).toBe(PlacementKind.Outdated);
    expect(load).not.toHaveBeenCalled();
  });
});
