import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import type { Observable } from "rxjs";
import {
  ChangeKind,
  FileContentKind,
  PullRequestState,
  ReviewDecision,
  ReviewService,
} from "../../../api";
import type {
  DraftResponse,
  FileChangeResponse,
  FileContentResponse,
  PullRequestReviewResponse,
  Reviewer,
  RevisionResponse,
} from "../../../api";
import { recorded } from "../../../../testing/recorded.testing";
import reviewContent from "../../../../testing/recorded/reviewContent.json";
import reviewGet from "../../../../testing/recorded/reviewGet.json";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { CLOCK } from "../../../core/shell/sync-status";
import { ReviewPageContent } from "./review-page-content.facade";
import { ReviewPageThreads } from "./review-page-threads.facade";
import { ReviewPageFacade } from "./review-page.facade";
import { AnchorKind, Side } from "./threads";
import { makeAnchor, makeIdentity, makeThread } from "./threads.testing";

export const REPO = "repo-1";
export const PR_ID = 7;

export const revision = (
  id: string,
  ordinal: number,
  overrides: Partial<RevisionResponse> = {},
): RevisionResponse => {
  const item = recorded<PullRequestReviewResponse>(reviewGet);
  const rev = item.revisions[0];
  if (rev === undefined) throw new Error("reviewGet recording has no revision");
  rev.id = id;
  rev.ordinal = ordinal;
  rev.baseSha = "base";
  rev.headSha = `head-${id}`;
  rev.createdAt = "2026-12-20T09:00:00.000Z";
  return Object.assign(rev, overrides);
};

export const change = (
  path: string,
  overrides: Partial<FileChangeResponse> = {},
): FileChangeResponse => {
  const item = recorded<PullRequestReviewResponse>(reviewGet);
  const file = item.files[0];
  if (file === undefined) throw new Error("reviewGet recording has no file");
  file.path = path;
  file.kind = ChangeKind.MODIFY;
  file.oldObjectId = `old-${path}`;
  file.newObjectId = `new-${path}`;
  delete file.oldPath;
  delete file.trackingId;
  return Object.assign(file, overrides);
};

/** A reviewer with defaults; override any field. */
export function makeReviewer(overrides: Partial<Reviewer> = {}): Reviewer {
  const reviewer =
    recorded<PullRequestReviewResponse>(reviewGet).pullRequest.reviewers[0];
  if (reviewer === undefined)
    throw new Error("reviewGet recording has no reviewer");
  reviewer.identity = makeIdentity();
  reviewer.decision = ReviewDecision.APPROVE;
  delete reviewer.isRequired;
  if (overrides.identity !== undefined)
    reviewer.identity = makeIdentity({
      id: overrides.identity.id,
      displayName: overrides.identity.displayName,
      isGroup: overrides.identity.isGroup,
    });
  if (overrides.decision !== undefined) reviewer.decision = overrides.decision;
  if (overrides.isRequired !== undefined)
    reviewer.isRequired = overrides.isRequired;
  return reviewer;
}

export const text = (body: string): FileContentResponse => ({
  ...recorded<FileContentResponse>(reviewContent),
  kind: FileContentKind.TEXT,
  text: body,
  sizeBytes: body.length,
  lineCount: body.split("\n").length,
});

export const binary = (): FileContentResponse => ({
  ...recorded<FileContentResponse>(reviewContent),
  kind: FileContentKind.BINARY,
  text: "",
  sizeBytes: 3,
  lineCount: 0,
});

/** A review response: description and no threads unless overridden; two revisions, latest `r2`. */
export function reviewResponse(
  overrides: Partial<PullRequestReviewResponse> = {},
): PullRequestReviewResponse {
  const item = recorded<PullRequestReviewResponse>(reviewGet);
  const pullRequest = item.pullRequest;
  pullRequest.id = PR_ID;
  pullRequest.title = "Fix it";
  pullRequest.description = "Why";
  pullRequest.draft = false;
  pullRequest.state = PullRequestState.OPEN;
  pullRequest.repositoryId = REPO;
  pullRequest.repo = "web";
  pullRequest.author.id = "u";
  pullRequest.author.displayName = "Ann";
  pullRequest.author.isGroup = false;
  pullRequest.target = "main";
  pullRequest.source = "fix";
  pullRequest.commentCount = 0;
  pullRequest.reviewers = [];
  pullRequest.createdAt = "2026-12-20T08:00:00.000Z";
  pullRequest.updatedAt = "2026-12-20T08:00:00.000Z";
  pullRequest.mine = false;
  pullRequest.url = "https://example.test/7";
  item.revisions = [revision("r1", 1), revision("r2", 2)];
  item.revisionId = "r2";
  item.files = [change("a.ts"), change("b.ts")];
  item.skippedFiles = 0;
  item.threads = [];
  item.viewed = [];
  return Object.assign(item, overrides);
}

/** A thread on `path` line `line` (right side) made on revision `revisionId`. */
export const lineThread = (
  id: string,
  path: string,
  line: number,
  revisionId: string,
) =>
  makeThread({
    id,
    revisionId,
    anchor: makeAnchor({
      kind: AnchorKind.LINE,
      path,
      side: Side.RIGHT,
      startLine: line,
      endLine: line,
    }),
  });

/** A `ReviewService` stand-in; `content` answers by `commit:path` unless a key is missing. */
export function apiStub(
  review: PullRequestReviewResponse,
  contents: Record<string, FileContentResponse> = {},
) {
  return {
    reviewGet: vi.fn(() => of(review)),
    reviewDrafts: vi.fn((): Observable<DraftResponse[]> => of([])),
    reviewContent: vi.fn(
      (
        _repo: string,
        _id: number,
        path: string,
        commit: string,
      ): Observable<FileContentResponse> =>
        of(contents[`${commit}:${path}`] ?? text(`${commit}:${path}`)),
    ),
    reviewCreateThread: vi.fn(),
    reviewReply: vi.fn(),
    reviewSetThreadStatus: vi.fn(() => of(undefined)),
    reviewSetDecision: vi.fn(() => of(undefined)),
    reviewSetViewed: vi.fn(() => of(undefined)),
    reviewSaveDraft: vi.fn(() => of(undefined)),
  };
}

/** Provider entry that replaces the generated review service with a stub. */
export const provideApi = (api: ReturnType<typeof apiStub>) => ({
  provide: ReviewService,
  useValue: api,
});

/** Runs effects and resource loads, then lets the content fetches (promises and microtasks) finish. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    TestBed.tick();
    await Promise.resolve();
  }
}

/** Loads the review and waits until it and the opened entry have settled. */
export async function loadReview(
  facade: ReviewPageFacade,
  repositoryId = REPO,
  id = PR_ID,
): Promise<void> {
  facade.load(repositoryId, id);
  await settle();
}

/** A facade over a stubbed API, fake timers on; call `vi.useRealTimers()` after. */
export function setup(
  review = reviewResponse(),
  contents: Record<string, FileContentResponse> = {},
) {
  vi.useFakeTimers();
  const api = apiStub(review, contents);
  TestBed.configureTestingModule({
    providers: [
      ReviewPageFacade,
      ReviewPageContent,
      ReviewPageThreads,
      { provide: ReviewService, useValue: api },
      {
        provide: ConnectionSwitcher,
        useValue: {
          activeConnection: signal({ id: "c1", providerKind: "AZURE_DEVOPS" }),
          providers: signal([
            {
              kind: "AZURE_DEVOPS",
              capabilities: {
                decisionOptions: [ReviewDecision.APPROVE],
                threadStatus: true,
              },
            },
          ]),
        },
      },
      { provide: CLOCK, useValue: () => Date.parse("2026-12-20T10:00:00Z") },
    ],
  });
  return { api, facade: TestBed.inject(ReviewPageFacade) };
}
