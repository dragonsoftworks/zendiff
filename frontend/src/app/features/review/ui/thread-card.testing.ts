import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { CLOCK } from "../../../core/shell/sync-status";
import type { CommentThreadView, ThreadStatus } from "../data/review-ui.facade";
import { BASE_TIME_MS } from "../data/threads.testing";
import { ThreadCardComponent } from "./thread-card.component";

export interface ThreadCardOptions {
  thread: CommentThreadView;
  nowMs?: number;
  canReply?: boolean;
  canSetStatus?: boolean;
  statusOptions?: readonly ThreadStatus[];
  outdated?: boolean;
  mentions?: Readonly<Record<string, string>>;
  offline?: boolean;
  replyDraft?: string;
}

export interface ThreadCardHarness {
  readonly fixture: ComponentFixture<ThreadCardComponent>;
  readonly root: HTMLElement;
  readonly replies: string[];
  readonly statuses: ThreadStatus[];
  readonly retries: number[];
  readonly drafts: string[];
  setThread(thread: CommentThreadView): void;
}

function applyCardInputs(
  fixture: ComponentFixture<ThreadCardComponent>,
  options: ThreadCardOptions,
): void {
  const ref = fixture.componentRef;
  ref.setInput("thread", options.thread);
  if (options.canReply !== undefined)
    ref.setInput("canReply", options.canReply);
  if (options.canSetStatus !== undefined)
    ref.setInput("canSetStatus", options.canSetStatus);
  if (options.statusOptions !== undefined)
    ref.setInput("statusOptions", options.statusOptions);
  if (options.outdated !== undefined)
    ref.setInput("outdated", options.outdated);
  if (options.mentions !== undefined)
    ref.setInput("mentions", options.mentions);
  if (options.offline !== undefined) ref.setInput("offline", options.offline);
  if (options.replyDraft !== undefined)
    ref.setInput("replyDraft", options.replyDraft);
}

export function createThreadCard(
  options: ThreadCardOptions,
): ThreadCardHarness {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: CLOCK,
        useValue: () => options.nowMs ?? BASE_TIME_MS + 3_600_000,
      },
    ],
  });
  const fixture = TestBed.createComponent(ThreadCardComponent);
  applyCardInputs(fixture, options);

  const replies: string[] = [];
  const statuses: ThreadStatus[] = [];
  const retries: number[] = [];
  const drafts: string[] = [];
  fixture.componentInstance.reply.subscribe((v) => replies.push(v));
  fixture.componentInstance.statusChange.subscribe((v) => statuses.push(v));
  fixture.componentInstance.retry.subscribe(() => retries.push(1));
  fixture.componentInstance.replyDraftChange.subscribe((v) => drafts.push(v));
  fixture.detectChanges();

  const root: HTMLElement = fixture.nativeElement;
  return {
    fixture,
    root,
    replies,
    statuses,
    retries,
    drafts,
    setThread(thread: CommentThreadView) {
      fixture.componentRef.setInput("thread", thread);
      fixture.detectChanges();
    },
  };
}
