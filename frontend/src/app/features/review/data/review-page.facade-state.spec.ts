import { AnchorKind, ReviewDecision, ThreadStatus } from "../../../api";
import { throwError } from "rxjs";
import { AppError } from "../../../shared/util/app-error";
import { WriteKind } from "./review-page.facade";
import {
  PR_ID,
  REPO,
  change,
  reviewResponse,
  setup,
} from "./review-page.testing";
import { makeComment, makeThread } from "./threads.testing";

const denied = () =>
  throwError(() => new AppError(403, "review.forbidden", "x"));

afterEach(() => {
  vi.useRealTimers();
});

describe("ReviewPageFacade capabilities", () => {
  it("reads decision options and thread status support from the active provider", async () => {
    const { facade } = setup();
    await facade.load(REPO, PR_ID);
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
    await facade.load(REPO, PR_ID);
    expect(facade.threadCounts().get("a.ts")).toBe(2);
    expect(facade.threadCounts().get("b.ts")).toBe(1);
  });

  it("puts the reason of a failed reply on the thread and retries it by thread id", async () => {
    const { api, facade } = setup(
      reviewResponse({
        threads: [makeThread({ id: "t1", comments: [makeComment()] })],
      }),
    );
    await facade.load(REPO, PR_ID);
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
    await facade.load(REPO, PR_ID);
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
    await facade.load(REPO, PR_ID);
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
