import { TestBed } from "@angular/core/testing";
import { ReviewPageFacade } from "../data/review-page.facade";
import { WriteKind } from "../data/review-writes";
import { AnchorKind, Side, ThreadStatus } from "../data/threads";
import { ReviewThreadActions } from "./review-page.thread-actions";

function setup(createThread = vi.fn().mockResolvedValue(true)) {
  const facade = {
    createThread,
    reply: vi.fn().mockResolvedValue(true),
    saveDraft: vi.fn().mockResolvedValue(undefined),
    setThreadStatus: vi.fn().mockResolvedValue(undefined),
    setDecision: vi.fn().mockResolvedValue(undefined),
    retryFor: vi.fn().mockResolvedValue(true),
    failureText: vi.fn().mockReturnValue(undefined),
    failureTokenUrl: vi.fn().mockReturnValue(undefined),
    selectedFile: vi.fn().mockReturnValue({ path: "src/a.ts" }),
    threads: vi.fn().mockReturnValue([]),
    draft: vi.fn().mockReturnValue(""),
  };
  TestBed.configureTestingModule({
    providers: [
      ReviewThreadActions,
      { provide: ReviewPageFacade, useValue: facade },
    ],
  });
  return { facade, actions: TestBed.inject(ReviewThreadActions) };
}

describe("ReviewThreadActions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens and closes the composer and derives its draft key", () => {
    const { actions } = setup();
    expect(actions.composeDraftKey()).toBe("");
    actions.openCompose(Side.LEFT, 4, 6);
    expect(actions.compose()).toEqual({
      side: Side.LEFT,
      startLine: 4,
      endLine: 6,
    });
    expect(actions.composeDraftKey()).toBe("file:src/a.ts:LEFT:4");
    actions.closeCompose();
    expect(actions.compose()).toBeUndefined();
  });

  it("sends the inline thread on the composer's side and range and closes it", async () => {
    const { actions, facade } = setup();
    actions.openCompose(Side.RIGHT, 2, 3);
    await actions.sendInline("hi");
    expect(facade.createThread).toHaveBeenCalledWith({
      anchor: {
        kind: AnchorKind.LINE,
        path: "src/a.ts",
        side: Side.RIGHT,
        startLine: 2,
        endLine: 3,
      },
      draftKey: "file:src/a.ts:RIGHT:2",
      body: "hi",
    });
    expect(actions.compose()).toBeUndefined();
  });

  it("reopens the composer when the inline send fails", async () => {
    const { actions } = setup(vi.fn().mockResolvedValue(false));
    actions.openCompose(Side.LEFT, 1, 1);
    await actions.sendInline("hi");
    expect(actions.compose()).toEqual({
      side: Side.LEFT,
      startLine: 1,
      endLine: 1,
    });
  });

  it("does nothing when no composer is open", async () => {
    const { actions, facade } = setup();
    await actions.sendInline("hi");
    expect(facade.createThread).not.toHaveBeenCalled();
  });
});

describe("ReviewThreadActions threads", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("creates a PR-level thread with the PR draft key", () => {
    const { actions, facade } = setup();
    actions.newPrThread("body");
    expect(facade.createThread).toHaveBeenCalledWith({
      anchor: { kind: AnchorKind.PULL_REQUEST },
      draftKey: "pr",
      body: "body",
    });
  });

  it("routes replies, drafts and status changes by thread id", () => {
    const { actions, facade } = setup();
    actions.replyTo({ threadId: "t1", body: "r" });
    expect(facade.reply).toHaveBeenCalledWith("t1", "reply:t1", "r");
    actions.replyDraft({ threadId: "t1", body: "d" });
    expect(facade.saveDraft).toHaveBeenCalledWith("reply:t1", "d");
    actions.setStatus({ threadId: "t1", status: ThreadStatus.RESOLVED });
    expect(facade.setThreadStatus).toHaveBeenCalledWith(
      "t1",
      ThreadStatus.RESOLVED,
    );
  });

  it("retries a status change when no reply was pending", async () => {
    const { actions, facade } = setup();
    facade.retryFor.mockResolvedValueOnce(false);
    actions.retryThread("t1");
    await vi.runAllTimersAsync();
    expect(facade.retryFor).toHaveBeenNthCalledWith(1, WriteKind.Reply, "t1");
    expect(facade.retryFor).toHaveBeenNthCalledWith(2, WriteKind.Status, "t1");
  });

  it("reads inline failures for the selected file only", () => {
    const { actions, facade } = setup();
    facade.failureText.mockReturnValue("boom");
    expect(actions.inlineError()).toBe("boom");
    expect(facade.failureText).toHaveBeenCalledWith(
      WriteKind.NewThread,
      "src/a.ts",
    );
    facade.selectedFile.mockReturnValue(undefined);
    expect(actions.inlineError()).toBeUndefined();
    expect(actions.inlineTokenUrl()).toBeUndefined();
  });
});
