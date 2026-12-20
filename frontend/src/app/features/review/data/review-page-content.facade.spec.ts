import { TestBed } from "@angular/core/testing";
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
  next: undefined,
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

  it("warms the next file in a microtask, not on a timer", async () => {
    vi.useFakeTimers();
    const { api, content } = setup();
    await content.open(request({ next: change("b.ts") }));
    await Promise.resolve();
    const paths = api.reviewContent.mock.calls.map((c) => c[2]);
    expect(paths.filter((p) => p === "b.ts")).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("drops the prefetch when another file was opened meanwhile", async () => {
    vi.useFakeTimers();
    const { api, content } = setup();
    const first = content.open(request({ next: change("b.ts") }));
    content.clear();
    await first;
    await Promise.resolve();
    expect(api.reviewContent.mock.calls.some((c) => c[2] === "b.ts")).toBe(
      false,
    );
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

  it("clear shows nothing", async () => {
    vi.useFakeTimers();
    const { content } = setup();
    await content.open(request());
    content.clear();
    expect(content.fileView()).toBeUndefined();
  });
});
