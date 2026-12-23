import { AnchorKind, Side, ThreadStatus } from "../data/review-ui.facade";
import type { CommentThreadView } from "../data/review-ui.facade";
import {
  BASE_TIME_MS,
  makeComment,
  makeIdentity,
  makeThread,
} from "../data/threads.testing";
import { createPrOverview } from "./pr-overview.testing";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(BASE_TIME_MS + 3_600_000);
});

afterEach(() => {
  vi.useRealTimers();
});

function lineThread(
  id: string,
  path: string,
  line: number,
  overrides: Partial<CommentThreadView> = {},
): CommentThreadView {
  const anchor = {
    kind: AnchorKind.LINE,
    path,
    side: Side.RIGHT,
    startLine: line,
    endLine: line,
  };
  return makeThread({ id, anchor, ...overrides });
}

const PATHS = ["src/a.ts", "src/b.ts"];

function rows(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(".file-thread-row"));
}

describe("PrOverviewComponent comments on files", () => {
  it("lists rows in files-pane order then line, with the right text", () => {
    const fileAnchor = { kind: AnchorKind.FILE, path: "src/a.ts" };
    const h = createPrOverview({
      filePaths: PATHS,
      fileThreads: [
        lineThread("t3", "src/b.ts", 2),
        lineThread("t2", "src/a.ts", 30, {
          comments: [
            makeComment({
              id: "c1",
              author: makeIdentity({ displayName: "Bob" }),
              body: "First line\nsecond line",
            }),
            makeComment({ id: "c2", parentId: "c1", body: "reply" }),
          ],
        }),
        lineThread("t1", "src/a.ts", 5),
        makeThread({ id: "tf", anchor: fileAnchor }),
      ],
    });
    const text = rows(h.root).map((r) => r.textContent?.replace(/\s+/g, " "));
    expect(text).toHaveLength(4);
    expect(text[0]).toContain("src/a.ts");
    expect(text[0]).not.toContain(":");
    expect(text[1]).toContain("a.ts:5");
    expect(text[2]).toContain("a.ts:30");
    expect(text[2]).toContain("Bob");
    expect(text[2]).toContain("First line");
    expect(text[2]).not.toContain("second line");
    expect(text[2]).toContain("Open");
    expect(text[2]).toContain("1 reply");
    expect(text[3]).toContain("b.ts:2");
  });

  it("applies the scope filter, counting both sections", () => {
    const h = createPrOverview({
      filePaths: PATHS,
      fileThreads: [
        lineThread("open", "src/a.ts", 1),
        lineThread("done", "src/a.ts", 2, { status: ThreadStatus.RESOLVED }),
      ],
    });
    expect(rows(h.root)).toHaveLength(1);
    const buttons = Array.from(
      h.root.querySelectorAll<HTMLButtonElement>(".scope-btn"),
    );
    expect(
      buttons.map((b) => b.textContent?.trim().replace(/\s+/g, " ")),
    ).toEqual(["Active(1)", "Resolved(1)", "All(2)"]);
    buttons[1]?.click();
    h.fixture.detectChanges();
    expect(rows(h.root)).toHaveLength(1);
    expect(rows(h.root)[0]?.textContent).toContain("Resolved");
    buttons[2]?.click();
    h.fixture.detectChanges();
    expect(rows(h.root)).toHaveLength(2);
  });
});

describe("PrOverviewComponent file thread rows as controls", () => {
  it("emits the file and thread when a row is clicked", () => {
    const h = createPrOverview({
      filePaths: PATHS,
      fileThreads: [lineThread("t9", "src/b.ts", 7)],
    });
    const row = rows(h.root)[0];
    expect(row?.tagName).toBe("BUTTON");
    row?.click();
    expect(h.fileOpens).toEqual([{ path: "src/b.ts", threadId: "t9" }]);
  });

  it("shows a row for a file gone from the latest version, inert", () => {
    const h = createPrOverview({
      filePaths: PATHS,
      fileThreads: [lineThread("old", "src/gone.ts", 3)],
    });
    const row = rows(h.root)[0];
    expect(row?.tagName).not.toBe("BUTTON");
    expect(row?.textContent).toContain("file not in this version");
    row?.click();
    expect(h.fileOpens).toEqual([]);
  });

  it("hides the section when there are no file threads", () => {
    const h = createPrOverview({ filePaths: PATHS });
    expect(h.root.querySelector(".file-threads-section")).toBeNull();
  });
});
