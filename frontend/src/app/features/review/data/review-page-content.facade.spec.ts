import { TestBed } from "@angular/core/testing";
import { Subject, finalize, of, take } from "rxjs";
import { FileContentKind } from "../../../api";
import type { FileContentResponse } from "../../../api";
import { recorded } from "../../../../testing/recorded.testing";
import reviewContent from "../../../../testing/recorded/reviewContent.json";
import { ContentStatus } from "./review-page.model";
import { ReviewPageContent } from "./review-page-content.facade";
import type { OpenRequest } from "./review-page-content.facade";
import {
  PR_ID,
  REPO,
  apiStub,
  change,
  lineThread,
  provideApi,
  revision,
  reviewResponse,
  settle,
  text,
} from "./review-page.testing";
import { PlacementKind } from "./thread-anchoring";

afterEach(() => {
  vi.useRealTimers();
});

function setup(contents: Record<string, ReturnType<typeof text>> = {}) {
  const api = apiStub(reviewResponse(), contents);
  TestBed.configureTestingModule({
    providers: [ReviewPageContent, provideApi(api)],
  });
  const content = TestBed.inject(ReviewPageContent);
  content.bind(REPO, PR_ID);
  return { api, content };
}

const request = (overrides: Partial<OpenRequest> = {}): OpenRequest => ({
  file: change("a.ts"),
  revision: revision("r2", 2),
  revisions: [revision("r1", 1), revision("r2", 2)],
  latestRevisionId: "r2",
  threads: [],
  prefetch: [],
  full: false,
  ...overrides,
});

describe("ReviewPageContent", () => {
  it("opens a file: loading first, then both sides", async () => {
    vi.useFakeTimers();
    const { api, content } = setup();
    const opened = content.open(request());
    expect(content.fileView()?.status).toBe(ContentStatus.Loading);
    await opened;
    expect(content.fileView()?.status).toBe(ContentStatus.Ready);
    expect(content.fileView()?.modified).toBe("head-r2:a.ts");
    expect(api.reviewContent).toHaveBeenCalledTimes(2);
  });

  it("places a thread of an older revision on the latest content", async () => {
    vi.useFakeTimers();
    const { content } = setup({
      "head-r1:a.ts": text("one\ntwo"),
      "head-r2:a.ts": text("zero\none\ntwo"),
    });
    await content.open(
      request({ threads: [lineThread("t1", "a.ts", 1, "r1")] }),
    );
    const placement = content.placements().get("t1");
    expect(placement?.kind).toBe(PlacementKind.Placed);
    expect(placement?.anchor.startLine).toBe(2);
  });

  it("keeps the shown diff while the next file loads", async () => {
    vi.useFakeTimers();
    const { content } = setup();
    await content.open(request());
    expect(content.skeleton()).toBe(false);
    const next = content.open(request({ file: change("b.ts") }));
    expect(content.fileView()?.path).toBe("a.ts");
    expect(content.skeleton()).toBe(true);
    await next;
    expect(content.fileView()?.path).toBe("b.ts");
    expect(content.fileView()?.key).toBe(
      "b.ts:" +
        (change("b.ts").newObjectId ?? "") +
        ":" +
        (change("b.ts").oldObjectId ?? ""),
    );
    expect(content.skeleton()).toBe(false);
  });

  it("clear shows nothing", async () => {
    vi.useFakeTimers();
    const { content } = setup();
    await content.open(request());
    content.clear();
    expect(content.fileView()).toBeUndefined();
  });
});

describe("ReviewPageContent prefetch", () => {
  it("warms the listed files in order in a microtask, not on a timer", async () => {
    vi.useFakeTimers();
    const { api, content } = setup();
    await content.open(
      request({ prefetch: [change("b.ts"), change("c.ts"), change("d.ts")] }),
    );
    await settle();
    const paths = api.reviewContent.mock.calls.map((c) => c[2]);
    expect(paths.slice(2)).toEqual([
      "b.ts",
      "c.ts",
      "d.ts",
      "b.ts",
      "c.ts",
      "d.ts",
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps at most 4 prefetch requests in flight", async () => {
    vi.useFakeTimers();
    const gates: Subject<FileContentResponse>[] = [];
    let live = 0;
    let peak = 0;
    const { api, content } = setup();
    let opening = true;
    api.reviewContent.mockImplementation(
      (_r: string, _i: number, path: string, commit: string) => {
        if (opening) return of(text(`${commit}:${path}`));
        const gate = new Subject<FileContentResponse>();
        gates.push(gate);
        live += 1;
        peak = Math.max(peak, live);
        return gate.pipe(
          take(1),
          finalize(() => (live -= 1)),
        );
      },
    );
    await content.open(
      request({
        prefetch: Array.from({ length: 10 }, (_, i) => change(`f${i}.ts`)),
      }),
    );
    opening = false;
    await settle();
    expect(live).toBe(4);
    for (let round = 0; round < 40; round++) {
      for (const gate of gates.splice(0)) gate.next(text("x"));
      await settle();
    }
    expect(peak).toBe(4);
    expect(api.reviewContent.mock.calls.length).toBe(2 + 20);
  });
});

describe("ReviewPageContent prefetch skips and stops", () => {
  it("skips cached refs and the second side of a binary file", async () => {
    vi.useFakeTimers();
    const binary: FileContentResponse = {
      ...recorded<FileContentResponse>(reviewContent),
      kind: FileContentKind.BINARY,
      text: "",
      sizeBytes: 9,
      lineCount: 0,
    };
    const { api, content } = setup({ "base:bin.png": binary });
    await content.open(
      request({ prefetch: [change("a.ts"), change("bin.png")] }),
    );
    await settle();
    const paths = api.reviewContent.mock.calls.map((c) => c[2]);
    expect(paths.filter((p) => p === "a.ts")).toHaveLength(2);
    expect(paths.filter((p) => p === "bin.png")).toHaveLength(1);
  });

  it("stops warming when the pull request changes", async () => {
    vi.useFakeTimers();
    const { api, content } = setup();
    await content.open(
      request({
        prefetch: Array.from({ length: 8 }, (_, i) => change(`f${i}.ts`)),
      }),
    );
    content.bind(REPO, PR_ID + 1);
    await settle();
    expect(api.reviewContent.mock.calls.some((c) => c[2] === "f7.ts")).toBe(
      false,
    );
  });

  it("drops the prefetch when another file was opened meanwhile", async () => {
    vi.useFakeTimers();
    const { api, content } = setup();
    const first = content.open(request({ prefetch: [change("b.ts")] }));
    content.clear();
    await first;
    await settle();
    expect(api.reviewContent.mock.calls.some((c) => c[2] === "b.ts")).toBe(
      false,
    );
  });
});

describe("ReviewPageContent skeleton", () => {
  it("uncached open: the old view stays mounted and the skeleton shows until loaded", async () => {
    vi.useFakeTimers();
    const { content } = setup();
    await content.open(request());
    expect(content.skeleton()).toBe(false);
    const next = content.open(request({ file: change("b.ts") }));
    expect(content.skeleton()).toBe(true);
    expect(content.fileView()?.status).toBe(ContentStatus.Ready);
    await next;
    expect(content.skeleton()).toBe(false);
  });

  it("cached open: no skeleton, the previous diff stays", async () => {
    vi.useFakeTimers();
    const { content } = setup();
    await content.open(request());
    await content.open(request({ file: change("b.ts") }));
    const back = content.open(request());
    expect(content.skeleton()).toBe(false);
    expect(content.fileView()?.path).toBe("b.ts");
    await back;
    expect(content.fileView()?.path).toBe("a.ts");
  });
});
