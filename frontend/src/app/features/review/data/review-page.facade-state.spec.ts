import { AnchorKind, ReviewDecision, ThreadStatus } from "../../../api";
import type { PullRequestReviewResponse } from "../../../api";
import { Subject, of, throwError } from "rxjs";
import { AppError } from "../../../shared/util/app-error";
import { LoadStatus } from "./review-page.facade";
import { WriteKind } from "./review-writes";
import {
  PR_ID,
  REPO,
  change,
  loadReview,
  reviewResponse,
  settle,
  setup,
} from "./review-page.testing";
import { makeComment, makeThread } from "./threads.testing";

const denied = () =>
  throwError(() => new AppError(403, "review.forbidden", "x"));

afterEach(() => {
  vi.useRealTimers();
});

describe("ReviewPageFacade load lifecycle", () => {
  it("is idle before a load, loading while in flight and ready when the review arrives", async () => {
    const { api, facade } = setup();
    expect(facade.status()).toBe(LoadStatus.Idle);
    const pending = new Subject<PullRequestReviewResponse>();
    api.reviewGet.mockReturnValueOnce(pending);
    facade.load(REPO, PR_ID);
    await settle();
    expect(facade.status()).toBe(LoadStatus.Loading);
    expect(facade.loading()).toBe(true);
    expect(facade.pullRequest()).toBeUndefined();
    pending.next(reviewResponse());
    pending.complete();
    await settle();
    expect(facade.status()).toBe(LoadStatus.Ready);
    expect(facade.pullRequest()?.title).toBe("Fix it");
  });

  it("recovers from a failed load on reload, fetching again", async () => {
    const { api, facade } = setup();
    api.reviewGet.mockReturnValueOnce(denied());
    await loadReview(facade);
    expect(facade.status()).toBe(LoadStatus.Failed);
    expect(facade.error()?.code).toBe("review.forbidden");
    await loadReview(facade);
    expect(api.reviewGet).toHaveBeenCalledTimes(2);
    expect(facade.status()).toBe(LoadStatus.Ready);
    expect(facade.error()).toBeUndefined();
  });

  it("replaces optimistic state with the reloaded review", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    await facade.setDecision(ReviewDecision.APPROVE);
    expect(facade.pullRequest()?.myDecision).toBe(ReviewDecision.APPROVE);
    await loadReview(facade);
    expect(api.reviewGet).toHaveBeenCalledTimes(2);
    expect(facade.pullRequest()?.myDecision).toBeUndefined();
  });
});

describe("ReviewPageFacade reload and switch", () => {
  it("keeps the last review on screen while the same pull request reloads, and clears it on a switch", async () => {
    const { api, facade } = setup(
      reviewResponse({ threads: [makeThread({ id: "t1" })] }),
    );
    await loadReview(facade);
    const pending = new Subject<PullRequestReviewResponse>();
    api.reviewGet.mockReturnValueOnce(pending);
    facade.load(REPO, PR_ID);
    await settle();
    expect(facade.status()).toBe(LoadStatus.Loading);
    expect(facade.pullRequest()?.title).toBe("Fix it");
    expect(facade.files().map((f) => f.path)).toEqual(["a.ts", "b.ts"]);
    expect(facade.threads().map((t) => t.id)).toEqual(["t1"]);
    const fresh = reviewResponse();
    pending.next({
      ...fresh,
      pullRequest: { ...fresh.pullRequest, title: "Fresh" },
      files: [change("c.ts")],
      threads: [makeThread({ id: "t2" })],
    });
    pending.complete();
    await settle();
    expect(facade.status()).toBe(LoadStatus.Ready);
    expect(facade.pullRequest()?.title).toBe("Fresh");
    expect(facade.files().map((f) => f.path)).toEqual(["c.ts"]);
    expect(facade.threads().map((t) => t.id)).toEqual(["t2"]);

    api.reviewGet.mockReturnValueOnce(new Subject());
    facade.load(REPO, 8);
    await settle();
    expect(facade.status()).toBe(LoadStatus.Loading);
    expect(facade.pullRequest()).toBeUndefined();
    expect(facade.files()).toEqual([]);
    expect(facade.threads()).toEqual([]);
  });

  it("ignores a slow answer for the previous pull request after a fast switch", async () => {
    const { api, facade } = setup();
    const slow = new Subject<PullRequestReviewResponse>();
    const other = reviewResponse();
    api.reviewGet
      .mockReturnValueOnce(slow)
      .mockReturnValueOnce(
        of({ ...other, pullRequest: { ...other.pullRequest, title: "Other" } }),
      );
    facade.load(REPO, PR_ID);
    await settle();
    await loadReview(facade, REPO, 8);
    expect(api.reviewGet).toHaveBeenLastCalledWith(REPO, 8);
    expect(facade.pullRequest()?.title).toBe("Other");
    slow.next(reviewResponse());
    slow.complete();
    await settle();
    expect(facade.pullRequest()?.title).toBe("Other");
    expect(facade.status()).toBe(LoadStatus.Ready);
  });
});

describe("ReviewPageFacade capabilities", () => {
  it("reads decision options and thread status support from the active provider", async () => {
    const { facade } = setup();
    await loadReview(facade);
    expect(facade.decisionOptions()).toEqual([ReviewDecision.APPROVE]);
    expect(facade.canSetThreadStatus()).toBe(true);
  });
});

describe("ReviewPageFacade thread state", () => {
  it("counts open threads per file", async () => {
    const line = (id: string, path: string, status: ThreadStatus) =>
      makeThread({
        id,
        status,
        anchor: { kind: AnchorKind.FILE, path },
      });
    const { facade } = setup(
      reviewResponse({
        files: [change("a.ts"), change("b.ts")],
        threads: [
          line("1", "a.ts", ThreadStatus.OPEN),
          line("2", "a.ts", ThreadStatus.OPEN),
          line("3", "a.ts", ThreadStatus.RESOLVED),
          line("4", "b.ts", ThreadStatus.OPEN),
        ],
      }),
    );
    await loadReview(facade);
    expect(facade.threadCounts().get("a.ts")).toBe(2);
    expect(facade.threadCounts().get("b.ts")).toBe(1);
  });

  it("puts the reason of a failed reply on the thread and retries it by thread id", async () => {
    const { api, facade } = setup(
      reviewResponse({
        threads: [makeThread({ id: "t1", comments: [makeComment()] })],
      }),
    );
    await loadReview(facade);
    api.reviewReply.mockReturnValueOnce(denied());
    await facade.reply("t1", "reply:t1", "text");
    expect(facade.threads()[0]?.error).toBe(
      "The token lacks permission to read pull requests.",
    );
    expect(facade.failureText(WriteKind.Reply, "t1")).toBeDefined();
    expect(facade.failureText(WriteKind.Reply, "other")).toBeUndefined();

    api.reviewReply.mockReturnValueOnce(
      throwError(() => new AppError(500, "x", "again")),
    );
    expect(await facade.retryFor(WriteKind.Reply, "t1")).toBe(false);
    expect(await facade.retryFor(WriteKind.Status, "t1")).toBe(false);
    expect(api.reviewReply).toHaveBeenCalledTimes(2);
  });

  it("tracks the decision as pending while it is sent", async () => {
    const { api, facade } = setup();
    await loadReview(facade);
    let during = false;
    api.reviewSetDecision.mockImplementationOnce(() => {
      during = facade.decisionPending();
      return throwError(() => new AppError(500, "x", "no"));
    });
    await facade.setDecision(ReviewDecision.APPROVE);
    expect(during).toBe(true);
    expect(facade.decisionPending()).toBe(false);
  });
});

describe("ReviewPageFacade missing-scope failures", () => {
  it("carries the token page of a missing-scope write failure to the thread and the lookup", async () => {
    const { api, facade } = setup(
      reviewResponse({
        threads: [makeThread({ id: "t1", comments: [makeComment()] })],
      }),
    );
    await loadReview(facade);
    const url = "https://dev.azure.com/acme/_usersSettings/tokens";
    api.reviewReply.mockReturnValueOnce(
      throwError(
        () =>
          new AppError(403, "review.forbidden", "x", {}, undefined, {
            requiredScopes: ["Code (Read & Write)"],
            tokenPageUrl: url,
          }),
      ),
    );
    await facade.reply("t1", "reply:t1", "text");
    expect(facade.threads()[0]?.error).toBe(
      "The token lacks Code (Read & Write).",
    );
    expect(facade.threads()[0]?.errorTokenUrl).toBe(url);
    expect(facade.failureTokenUrl(WriteKind.Reply, "t1")).toBe(url);
    expect(facade.failureTokenUrl(WriteKind.Reply, "other")).toBeUndefined();
  });
});
