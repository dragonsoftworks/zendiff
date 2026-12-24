import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { CLOCK } from "../../../core/shell/sync-status";
import { AnchorKind } from "../data/review-ui.facade";
import type { CommentThreadView, ThreadScope } from "../data/review-ui.facade";
import { BASE_TIME_MS, makeAnchor, makeThread } from "../data/threads.testing";
import { PrOverviewComponent } from "./pr-overview.component";
import type {
  FileThreadOpenEvent,
  ThreadDraftEvent,
  ThreadReplyEvent,
  ThreadStatusEvent,
} from "./pr-overview.component";

export function makePrThread(
  overrides: Partial<CommentThreadView> = {},
): CommentThreadView {
  return makeThread({
    anchor: makeAnchor({ kind: AnchorKind.PULL_REQUEST }),
    ...overrides,
  });
}

export interface PrOverviewOptions {
  description?: string;
  threads?: readonly CommentThreadView[];
  fileThreads?: readonly CommentThreadView[];
  filePaths?: readonly string[];
  mentions?: Readonly<Record<string, string>>;
  canComment?: boolean;
  canReply?: boolean;
  canSetStatus?: boolean;
  offline?: boolean;
  composerOpen?: boolean;
  newThreadDraft?: string;
  newThreadError?: string | undefined;
  replyDrafts?: Readonly<Record<string, string>>;
  scope?: ThreadScope;
  nowMs?: number;
}

export interface PrOverviewHarness {
  readonly fixture: ComponentFixture<PrOverviewComponent>;
  readonly root: HTMLElement;
  readonly newThreads: string[];
  readonly newThreadDrafts: string[];
  readonly newThreadRetries: number[];
  readonly replies: ThreadReplyEvent[];
  readonly replyDrafts: ThreadDraftEvent[];
  readonly statusChanges: ThreadStatusEvent[];
  readonly retries: string[];
  readonly fileOpens: FileThreadOpenEvent[];
  setInputs(updates: Partial<PrOverviewOptions>): void;
}

function applyOverviewInputs(
  fixture: ComponentFixture<PrOverviewComponent>,
  options: PrOverviewOptions,
): void {
  const ref = fixture.componentRef;
  if (options.description !== undefined) {
    ref.setInput("description", options.description);
  }
  if (options.threads !== undefined) {
    ref.setInput("threads", options.threads);
  }
  if (options.fileThreads !== undefined) {
    ref.setInput("fileThreads", options.fileThreads);
  }
  if (options.filePaths !== undefined) {
    ref.setInput("filePaths", options.filePaths);
  }
  if (options.mentions !== undefined) {
    ref.setInput("mentions", options.mentions);
  }
  if (options.canComment !== undefined) {
    ref.setInput("canComment", options.canComment);
  }
  if (options.canReply !== undefined) {
    ref.setInput("canReply", options.canReply);
  }
  if (options.canSetStatus !== undefined) {
    ref.setInput("canSetStatus", options.canSetStatus);
  }
  if (options.offline !== undefined) {
    ref.setInput("offline", options.offline);
  }
  if (options.composerOpen !== undefined) {
    ref.setInput("composerOpen", options.composerOpen);
  }
  if (options.newThreadDraft !== undefined) {
    ref.setInput("newThreadDraft", options.newThreadDraft);
  }
  if ("newThreadError" in options) {
    ref.setInput("newThreadError", options.newThreadError);
  }
  if (options.replyDrafts !== undefined) {
    ref.setInput("replyDrafts", options.replyDrafts);
  }
  if (options.scope !== undefined) {
    ref.setInput("scope", options.scope);
  }
}

export function createPrOverview(
  options: PrOverviewOptions = {},
): PrOverviewHarness {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: CLOCK,
        useValue: () => options.nowMs ?? BASE_TIME_MS + 3_600_000,
      },
    ],
  });
  const fixture = TestBed.createComponent(PrOverviewComponent);
  applyOverviewInputs(fixture, options);

  const newThreads: string[] = [];
  const newThreadDrafts: string[] = [];
  const newThreadRetries: number[] = [];
  const replies: ThreadReplyEvent[] = [];
  const replyDrafts: ThreadDraftEvent[] = [];
  const statusChanges: ThreadStatusEvent[] = [];
  const retries: string[] = [];

  const cmp = fixture.componentInstance;
  cmp.newThread.subscribe((v) => newThreads.push(v));
  cmp.newThreadDraftChange.subscribe((v) => newThreadDrafts.push(v));
  cmp.newThreadRetry.subscribe(() => newThreadRetries.push(1));
  cmp.reply.subscribe((v) => replies.push(v));
  cmp.replyDraftChange.subscribe((v) => replyDrafts.push(v));
  cmp.statusChange.subscribe((v) => statusChanges.push(v));
  cmp.retry.subscribe((v) => retries.push(v));
  const fileOpens: FileThreadOpenEvent[] = [];
  cmp.fileThreadOpen.subscribe((v) => fileOpens.push(v));
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  return {
    fixture,
    root,
    newThreads,
    newThreadDrafts,
    newThreadRetries,
    replies,
    replyDrafts,
    statusChanges,
    retries,
    fileOpens,
    setInputs(updates: Partial<PrOverviewOptions>) {
      applyOverviewInputs(fixture, updates);
      fixture.detectChanges();
    },
  };
}
