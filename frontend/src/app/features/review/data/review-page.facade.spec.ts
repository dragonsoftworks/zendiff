import { Subject, of, throwError } from "rxjs";
import {
  AnchorKind,
  ChangeKind,
  FileContentKind,
  ReviewDecision,
  Side,
  ThreadStatus,
} from "../../../api";
import type {
  CommentResponse,
  CommentThreadResponse,
  FileContentResponse,
} from "../../../api";
import { recorded } from "../../../../testing/recorded.testing";
import reviewContent from "../../../../testing/recorded/reviewContent.json";
import reviewCreateThread from "../../../../testing/recorded/reviewCreateThread.json";
import { AppError } from "../../../shared/util/app-error";
import { LoadStatus } from "./review-page.facade";
import { ContentStatus, EntryKind, fileDraftKey } from "./review-page.model";
import {
  PR_ID,
  REPO,
  change,
  lineThread,
  loadReview,
  reviewResponse,
  setup,
  text,
} from "./review-page.testing";
import { OutdatedReason, PlacementKind } from "./thread-anchoring";
import { makeAnchor, makeComment, makeThread } from "./threads.testing";

const problem = (code: string) => new AppError(403, code, "denied");

afterEach(() => {
  vi.useRealTimers();
});

describe("ReviewPageFacade load", () => {
  it("loads with one GET, groups the files and counts them", async () => {
    const { api, facade } = setup(
      reviewResponse({
        files: [change("src/a.ts"), change("src/a.spec.ts")],
        viewed: ["src/a.ts"],
      }),
    );
    await loadReview(facade);
    expect(api.reviewGet).toHaveBeenCalledTimes(1);
    expect(facade.status()).toBe(LoadStatus.Ready);
    expect(facade.groups().map((g) => g.id)).toEqual(["app", "test"]);
    expect(facade.counts()).toEqual({ filtered: 2, total: 2, viewed: 1 });
    expect(facade.latestRevisionId()).toBe("r2");
  });

  it("selects the Overview by default when there is a description", async () => {
    const { facade } = setup();
    await loadReview(facade);
    expect(facade.selected().kind).toBe(EntryKind.Overview);
    expect(facade.fileView()).toBeUndefined();
  });

  it("selects the Overview for a PR-level thread without a description", async () => {
    const pr = reviewResponse().pullRequest;
    pr.description = " ";
    const { facade } = setup(
      reviewResponse({
        pullRequest: pr,
        threads: [
          makeThread({
            anchor: makeAnchor({ kind: AnchorKind.PULL_REQUEST }),
          }),
        ],
      }),
    );
    await loadReview(facade);
    expect(facade.selected().kind).toBe(EntryKind.Overview);
    expect(facade.prThreads()).toHaveLength(1);
  });
});

describe("ReviewPageFacade load (2)", () => {
  it("selects the first file when there is nothing for the Overview", async () => {
    const pr = reviewResponse().pullRequest;
    pr.description = "";
    const { facade, api } = setup(reviewResponse({ pullRequest: pr }));
    await loadReview(facade);
    expect(facade.selected()).toEqual({ kind: EntryKind.File, path: "a.ts" });
    expect(facade.fileView()?.status).toBe(ContentStatus.Ready);
    expect(api.reviewContent).toHaveBeenCalledWith(
      REPO,
      PR_ID,
      "a.ts",
      "base",
      "old-a.ts",
      false,
    );
    expect(api.reviewContent).toHaveBeenCalledWith(
      REPO,
      PR_ID,
      "a.ts",
      "head-r2",
      "new-a.ts",
      false,
    );
  });

  it("keeps the failure and the scope of a refused load", async () => {
    const { api, facade } = setup();
    api.reviewGet.mockReturnValueOnce(
      throwError(() => problem("review.forbidden")),
    );
    await loadReview(facade);
    expect(facade.status()).toBe(LoadStatus.Failed);
    expect(facade.error()?.code).toBe("review.forbidden");
  });

  it("treats a failed drafts call as no drafts", async () => {
    const { api, facade } = setup();
    api.reviewDrafts.mockReturnValueOnce(throwError(() => problem("x")));
    await loadReview(facade);
    expect(facade.status()).toBe(LoadStatus.Ready);
  });
});

describe("ReviewPageFacade load (3)", () => {
  it("filters the files", async () => {
    const { facade } = setup();
    await loadReview(facade);
    facade.setFilter("b.ts");
    expect(facade.counts().filtered).toBe(1);
  });
});

describe("ReviewPageFacade content", () => {
  it("fetches each object once, prefetches the next file and steps through files", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    await facade.select({ kind: EntryKind.File, path: "a.ts" });
    // Both sides of a.ts, then both of b.ts warmed in a microtask: no timer.
    expect(api.reviewContent).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(0);
    expect(facade.previousFile()).toBeUndefined();
    expect(facade.nextFile()?.path).toBe("b.ts");

    await facade.step(1);
    expect(facade.fileView()?.path).toBe("b.ts");
    expect(api.reviewContent).toHaveBeenCalledTimes(4);
    await facade.step(1);
    expect(facade.selectedFile()?.path).toBe("b.ts");
    await facade.step(-1);
    expect(facade.selectedFile()?.path).toBe("a.ts");
    expect(api.reviewContent).toHaveBeenCalledTimes(4);
  });

  it("walk leaves the selection alone when it is not in the list", async () => {
    const { facade } = setup();
    await loadReview(facade);
    await facade.select({ kind: EntryKind.File, path: "gone.ts" });
    expect(await facade.walk(1)).toBe(true);
    expect(facade.selected()).toEqual({
      kind: EntryKind.File,
      path: "gone.ts",
    });
  });

  it("skips the missing side of an add and a delete", async () => {
    const added = change("new.ts", { kind: ChangeKind.ADD });
    delete added.oldObjectId;
    const { api, facade } = setup(
      reviewResponse({
        files: [added],
      }),
    );
    await loadReview(facade);
    await facade.select({ kind: EntryKind.File, path: "new.ts" });
    expect(api.reviewContent).toHaveBeenCalledTimes(1);
    expect(facade.fileView()?.original).toBe("");
  });
});

describe("ReviewPageFacade content (2)", () => {
  it("shows binary and too-large states and loads a large file on request", async () => {
    const { api, facade } = setup(reviewResponse(), {
      "head-r2:a.ts": {
        ...recorded<FileContentResponse>(reviewContent),
        kind: FileContentKind.TOO_LARGE,
        text: "",
        sizeBytes: 2_000_000,
        lineCount: 30_000,
      },
      "head-r2:b.ts": {
        ...recorded<FileContentResponse>(reviewContent),
        kind: FileContentKind.BINARY,
        text: "",
        sizeBytes: 10,
        lineCount: 0,
      },
    });
    await loadReview(facade);
    await facade.select({ kind: EntryKind.File, path: "a.ts" });
    expect(facade.fileView()?.status).toBe(ContentStatus.TooLarge);
    expect(facade.fileView()?.lineCount).toBe(30_000);
    api.reviewContent
      .mockReturnValueOnce(of(text("big")))
      .mockReturnValueOnce(of(text("big")));
    await facade.loadAnyway();
    expect(api.reviewContent).toHaveBeenCalledWith(
      REPO,
      PR_ID,
      "a.ts",
      "head-r2",
      "new-a.ts",
      true,
    );
    expect(facade.fileView()?.status).toBe(ContentStatus.Ready);
    await facade.select({ kind: EntryKind.File, path: "b.ts" });
    expect(facade.fileView()?.status).toBe(ContentStatus.Binary);
  });

  it("shows a failed state and fetches again on the next try", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    api.reviewContent.mockReturnValueOnce(
      throwError(() => problem("review.unavailable")),
    );
    await facade.select({ kind: EntryKind.File, path: "a.ts" });
    expect(facade.fileView()?.status).toBe(ContentStatus.Failed);
    expect(facade.fileView()?.error?.code).toBe("review.unavailable");
    await facade.select({ kind: EntryKind.File, path: "a.ts" });
    expect(facade.fileView()?.status).toBe(ContentStatus.Ready);
  });
});

describe("ReviewPageFacade content (3)", () => {
  it("drops a slow answer after another file was chosen", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    const slow = new Subject<ReturnType<typeof text>>();
    api.reviewContent.mockReturnValueOnce(slow).mockReturnValueOnce(slow);
    const first = facade.select({ kind: EntryKind.File, path: "a.ts" });
    await facade.select({ kind: EntryKind.File, path: "b.ts" });
    slow.next(text("late"));
    slow.complete();
    await first;
    expect(facade.fileView()?.path).toBe("b.ts");
  });

  it("clears the view when the Overview is selected", async () => {
    const { facade } = setup();
    await loadReview(facade);
    await facade.select({ kind: EntryKind.File, path: "a.ts" });
    await facade.select({ kind: EntryKind.Overview });
    expect(facade.fileView()).toBeUndefined();
  });
});

describe("ReviewPageFacade outdated threads", () => {
  it("places a thread of an older revision with the content it was made on", async () => {
    const { facade } = setup(
      reviewResponse({
        threads: [
          lineThread("t1", "a.ts", 2, "r1"),
          lineThread("t2", "a.ts", 1, "r2"),
        ],
      }),
      {
        "head-r1:a.ts": text("one\ntwo\nthree"),
        "head-r2:a.ts": text("one\nTWO\nthree"),
      },
    );
    await loadReview(facade);
    await facade.select({ kind: EntryKind.File, path: "a.ts" });
    const byId = new Map(
      facade.anchoredThreads().map((e) => [e.thread.threadId, e]),
    );
    const old = byId.get("t1")?.placement;
    expect(old?.kind).toBe(PlacementKind.Outdated);
    if (old?.kind === PlacementKind.Outdated) {
      expect(old.reason).toBe(OutdatedReason.Edited);
    }
    expect(byId.get("t2")?.placement.kind).toBe(PlacementKind.Placed);
  });

  it("moves an intact anchor with its lines", async () => {
    const { facade } = setup(
      reviewResponse({ threads: [lineThread("t1", "a.ts", 1, "r1")] }),
      {
        "head-r1:a.ts": text("one\ntwo"),
        "head-r2:a.ts": text("zero\none\ntwo"),
      },
    );
    await loadReview(facade);
    await facade.select({ kind: EntryKind.File, path: "a.ts" });
    const placement = facade.anchoredThreads()[0]?.placement;
    expect(placement?.kind).toBe(PlacementKind.Placed);
    expect(placement?.anchor.startLine).toBe(2);
  });
});

describe("ReviewPageFacade outdated threads (2)", () => {
  it("marks a thread outdated when the content of its revision is unavailable", async () => {
    const { api, facade } = setup(
      reviewResponse({ threads: [lineThread("t1", "a.ts", 1, "r1")] }),
    );
    api.reviewContent.mockImplementation(
      (_r: string, _i: number, _p: string, commit: string) =>
        commit === "head-r1"
          ? throwError(() => problem("review.unavailable"))
          : of(text("x")),
    );
    await loadReview(facade);
    await facade.select({ kind: EntryKind.File, path: "a.ts" });
    expect(facade.anchoredThreads()[0]?.placement.kind).toBe(
      PlacementKind.Outdated,
    );
  });

  it("leaves a thread outdated and deleted when its side no longer exists", async () => {
    const left = makeThread({
      id: "tl",
      revisionId: "r1",
      anchor: makeAnchor({
        kind: AnchorKind.LINE,
        path: "a.ts",
        side: Side.LEFT,
        startLine: 1,
        endLine: 1,
      }),
    });
    const { facade } = setup(
      reviewResponse({
        files: [change("a.ts", { kind: ChangeKind.ADD })],
        threads: [left],
      }),
    );
    await loadReview(facade);
    await facade.select({ kind: EntryKind.File, path: "a.ts" });
    const placement = facade.anchoredThreads()[0]?.placement;
    expect(placement?.kind).toBe(PlacementKind.Outdated);
  });
});

const server = (id: string): CommentThreadResponse => {
  const thread = recorded<CommentThreadResponse>(reviewCreateThread);
  thread.id = id;
  thread.anchor.startLine = 3;
  thread.anchor.endLine = 3;
  thread.comments = [makeComment({ id: "c-server", body: "hi" })];
  thread.updatedAt = "2026-12-20T10:00:00.000Z";
  thread.revisionId = "r2";
  return thread;
};

const key = fileDraftKey("a.ts", Side.RIGHT, 3);
const spec = {
  anchor: server("x").anchor,
  draftKey: key,
  body: "hi",
};

describe("ReviewPageFacade writes", () => {
  it("shows a new thread as pending, then confirms it silently and clears its draft", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    await facade.saveDraft(key, "hi");
    const reply = new Subject<CommentThreadResponse>();
    api.reviewCreateThread.mockReturnValue(reply);
    const done = facade.createThread(spec);
    expect(facade.threads()).toHaveLength(1);
    expect(facade.threads()[0]?.pending).toBe(true);
    reply.next(server("t-new"));
    reply.complete();
    expect(await done).toBe(true);
    expect(facade.threads().map((t) => t.id)).toEqual(["t-new"]);
    expect(facade.threads()[0]?.pending).toBeUndefined();
    expect(facade.draft(key)).toBe("");
    expect(facade.failures()).toEqual([]);
    expect(api.reviewSaveDraft).toHaveBeenLastCalledWith(REPO, PR_ID, key, {
      body: "",
    });
    expect(api.reviewCreateThread).toHaveBeenCalledWith(REPO, PR_ID, {
      kind: AnchorKind.LINE,
      body: "hi",
      path: "a.ts",
      side: Side.RIGHT,
      startLine: 3,
      endLine: 3,
      revisionId: "r2",
      trackingId: undefined,
    });
  });
});

describe("ReviewPageFacade writes (2)", () => {
  it("rolls a failed thread back with the reason, keeps the draft and sends again on Retry", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    await facade.saveDraft(key, "hi");
    api.reviewCreateThread.mockReturnValueOnce(
      throwError(() => problem("review.forbidden")),
    );
    expect(await facade.createThread(spec)).toBe(false);
    expect(facade.threads()).toEqual([]);
    expect(facade.draft(key)).toBe("hi");
    expect(facade.failures()).toHaveLength(1);
    expect(facade.failures()[0]?.error.code).toBe("review.forbidden");
    expect(api.reviewCreateThread).toHaveBeenCalledTimes(1);

    api.reviewCreateThread.mockReturnValueOnce(of(server("t-ok")));
    const id = facade.failures()[0]?.id ?? 0;
    expect(await facade.retry(id)).toBe(true);
    expect(api.reviewCreateThread).toHaveBeenCalledTimes(2);
    expect(facade.failures()).toEqual([]);
    expect(facade.threads().map((t) => t.id)).toEqual(["t-ok"]);
    expect(await facade.retry(id)).toBe(false);
  });
});

describe("ReviewPageFacade writes (3)", () => {
  it("adds a reply as pending, confirms it, and rolls it back on failure", async () => {
    const base = makeThread({ id: "t1" });
    const { api, facade } = setup(reviewResponse({ threads: [base] }));
    await loadReview(facade);
    const sent = new Subject<CommentResponse>();
    api.reviewReply.mockReturnValueOnce(sent);
    const done = facade.reply("t1", "reply:t1", "answer", "c-1");
    expect(facade.threads()[0]?.comments).toHaveLength(2);
    expect(facade.threads()[0]?.pending).toBe(true);
    sent.next(makeComment({ id: "c-real", body: "answer", parentId: "c-1" }));
    sent.complete();
    expect(await done).toBe(true);
    expect(facade.threads()[0]?.comments.map((c) => c.id)).toEqual([
      "c-1",
      "c-real",
    ]);
    expect(facade.threads()[0]?.pending).toBe(false);

    api.reviewReply.mockReturnValueOnce(
      throwError(() => problem("review.unavailable")),
    );
    expect(await facade.reply("t1", "reply:t1", "again")).toBe(false);
    expect(facade.threads()[0]?.comments.map((c) => c.id)).toEqual([
      "c-1",
      "c-real",
    ]);
    expect(facade.failures()[0]?.subject).toBe("t1");
    facade.dismiss(facade.failures()[0]?.id ?? 0);
    expect(facade.failures()).toEqual([]);
  });
});

describe("ReviewPageFacade writes (4)", () => {
  it("changes a thread status at once and restores it on failure", async () => {
    const { api, facade } = setup(
      reviewResponse({ threads: [makeThread({ id: "t1" })] }),
    );
    await loadReview(facade);
    const sent = new Subject<undefined>();
    api.reviewSetThreadStatus.mockReturnValueOnce(sent);
    const done = facade.setThreadStatus("t1", ThreadStatus.RESOLVED);
    expect(facade.threads()[0]?.status).toBe(ThreadStatus.RESOLVED);
    sent.next(undefined);
    sent.complete();
    expect(await done).toBe(true);
    expect(facade.threads()[0]?.pending).toBe(false);

    api.reviewSetThreadStatus.mockReturnValueOnce(
      throwError(() => problem("review.forbidden")),
    );
    expect(await facade.setThreadStatus("t1", ThreadStatus.WONT_FIX)).toBe(
      false,
    );
    expect(facade.threads()[0]?.status).toBe(ThreadStatus.RESOLVED);
  });

  it("sets my decision at once and restores the old one on failure", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    expect(await facade.setDecision(ReviewDecision.APPROVE)).toBe(true);
    expect(facade.pullRequest()?.myDecision).toBe(ReviewDecision.APPROVE);
    api.reviewSetDecision.mockReturnValueOnce(
      throwError(() => problem("review.forbidden")),
    );
    expect(await facade.setDecision(ReviewDecision.REJECT)).toBe(false);
    expect(facade.pullRequest()?.myDecision).toBe(ReviewDecision.APPROVE);
  });

  it("clears a decision that was unset before a failed change", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    api.reviewSetDecision.mockReturnValueOnce(throwError(() => problem("x")));
    await facade.setDecision(ReviewDecision.WAIT);
    expect(facade.pullRequest()?.myDecision).toBeUndefined();
  });
});

describe("ReviewPageFacade writes (5)", () => {
  it("toggles viewed at the current object id and rolls back on failure", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    expect(await facade.toggleViewed("a.ts")).toBe(true);
    expect(facade.viewed().get("a.ts")).toBe("new-a.ts");
    expect(api.reviewSetViewed).toHaveBeenLastCalledWith(REPO, PR_ID, {
      path: "a.ts",
      objectId: "new-a.ts",
      viewed: true,
    });
    expect(facade.counts().viewed).toBe(1);

    api.reviewSetViewed.mockReturnValueOnce(
      throwError(() => problem("review.forbidden")),
    );
    expect(await facade.toggleViewed("a.ts")).toBe(false);
    expect(facade.viewed().get("a.ts")).toBe("new-a.ts");
    expect(await facade.toggleViewed("missing.ts")).toBe(false);
  });
});

describe("ReviewPageFacade drafts", () => {
  it("loads drafts with the review and saves through the API", async () => {
    const { api, facade } = setup();
    api.reviewDrafts.mockReturnValueOnce(
      of([{ key: "pr", body: "note", updatedAt: "2026-12-20T09:00:00.000Z" }]),
    );
    await loadReview(facade);
    expect(facade.draft("pr")).toBe("note");
    await facade.saveDraft("reply:t1", "half");
    expect(facade.draft("reply:t1")).toBe("half");
    expect(api.reviewSaveDraft).toHaveBeenCalledWith(REPO, PR_ID, "reply:t1", {
      body: "half",
    });
    await facade.saveDraft("reply:t1", "");
    expect(facade.draft("reply:t1")).toBe("");
  });

  it("keeps the text and reports a failed save", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    api.reviewSaveDraft.mockReturnValueOnce(
      throwError(() => problem("review.unavailable")),
    );
    await facade.saveDraft("pr", "keep");
    expect(facade.draft("pr")).toBe("keep");
    expect(facade.draftError()?.code).toBe("review.unavailable");
    await facade.saveDraft("pr", "keep more");
    expect(facade.draftError()).toBeUndefined();
  });
});
