import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { of, throwError } from "rxjs";
import { AnchorKind, ThreadStatus } from "../../../api";
import { CLOCK } from "../../../core/shell/sync-status";
import { AppError } from "../../../shared/util/app-error";
import { ReviewPageThreads } from "./review-page-threads.facade";
import {
  PR_ID,
  REPO,
  apiStub,
  provideApi,
  reviewResponse,
} from "./review-page.testing";
import { WriteKind } from "./review-writes";
import { makeThread } from "./threads.testing";

const denied = () =>
  throwError(() => new AppError(403, "review.forbidden", "x"));

function setup() {
  const api = apiStub(reviewResponse());
  TestBed.configureTestingModule({
    providers: [
      ReviewPageThreads,
      provideApi(api),
      { provide: CLOCK, useValue: () => Date.parse("2026-12-20T10:00:00Z") },
    ],
  });
  const writes = TestBed.inject(ReviewPageThreads);
  writes.connect(
    signal({
      repositoryId: REPO,
      pullRequestId: PR_ID,
      threads: [makeThread({ id: "t1" })],
      drafts: [
        { key: "k", body: "saved", updatedAt: "2026-12-20T09:00:00.000Z" },
      ],
    }),
  );
  return { api, writes };
}

describe("ReviewPageThreads", () => {
  it("takes the loaded threads and drafts", () => {
    const { writes } = setup();
    expect(writes.threads().map((t) => t.id)).toEqual(["t1"]);
    expect(writes.draft("k")).toBe("saved");
    expect(writes.draft("other")).toBe("");
  });

  it("keeps a draft locally and records a save failure", async () => {
    const { api, writes } = setup();
    api.reviewSaveDraft.mockReturnValueOnce(denied());
    await writes.saveDraft("k", "new");
    expect(writes.draft("k")).toBe("new");
    expect(writes.draftError()?.code).toBe("review.forbidden");
  });

  it("restores a thread status on failure and sends it again on retry", async () => {
    const { api, writes } = setup();
    api.reviewSetThreadStatus.mockReturnValueOnce(denied());
    expect(await writes.setThreadStatus("t1", ThreadStatus.RESOLVED)).toBe(
      false,
    );
    expect(writes.threads()[0]?.status).toBe(ThreadStatus.OPEN);
    expect(writes.failureText(WriteKind.Status, "t1")).toBeDefined();
    api.reviewSetThreadStatus.mockReturnValueOnce(of(undefined));
    expect(await writes.retryFor(WriteKind.Status, "t1")).toBe(true);
    expect(writes.failures()).toEqual([]);
    expect(writes.threads()[0]?.status).toBe(ThreadStatus.RESOLVED);
  });

  it("shows a new thread at once and swaps it for the server's", async () => {
    const { api, writes } = setup();
    api.reviewCreateThread.mockReturnValue(of(makeThread({ id: "t2" })));
    const spec = {
      anchor: { kind: AnchorKind.PULL_REQUEST },
      body: "hi",
      draftKey: "d",
    };
    const sent = writes.createThread(spec, "r2", undefined);
    expect(writes.threads()).toHaveLength(2);
    expect(await sent).toBe(true);
    expect(writes.threads().map((t) => t.id)).toEqual(["t1", "t2"]);
  });

  it("dismisses a failure", async () => {
    const { api, writes } = setup();
    api.reviewReply.mockReturnValue(denied());
    await writes.reply("t1", "d", "x");
    const id = writes.failures()[0]?.id ?? -1;
    writes.dismiss(id);
    expect(writes.failures()).toEqual([]);
  });
});
