import { countLineChanges } from "./diff-editor-line-stats";

const change = (os: number, oe: number, ms: number, me: number) => ({
  originalStartLineNumber: os,
  originalEndLineNumber: oe,
  modifiedStartLineNumber: ms,
  modifiedEndLineNumber: me,
});

describe("countLineChanges", () => {
  it("is zero for no changes", () => {
    expect(countLineChanges([])).toEqual({ added: 0, removed: 0 });
  });

  it("counts an insertion (original end 0) as added only", () => {
    expect(countLineChanges([change(3, 0, 4, 6)])).toEqual({
      added: 3,
      removed: 0,
    });
  });

  it("counts a deletion (modified end 0) as removed only", () => {
    expect(countLineChanges([change(2, 3, 1, 0)])).toEqual({
      added: 0,
      removed: 2,
    });
  });

  it("sums both sides over several changes", () => {
    expect(
      countLineChanges([change(1, 2, 1, 4), change(10, 10, 12, 12)]),
    ).toEqual({ added: 5, removed: 3 });
  });
});
