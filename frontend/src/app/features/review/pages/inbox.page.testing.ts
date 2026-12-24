import { element } from "../../../shared/util/dom.testing";
import { CdkVirtualScrollViewport } from "@angular/cdk/scrolling";
import {} from "@angular/core";
import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { of } from "rxjs";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { FooterStatus } from "../../../core/shell/footer-status";
import {
  PULL_REQUEST_SOURCE,
  PullRequestState,
  ReviewFacade,
} from "../data/review.facade";
import type { PullRequest } from "../data/review.facade";
import { switcherStub } from "../data/review.testing";
import { InboxPage } from "./inbox.page";

export function pr(id: number, mine: boolean, now: number): PullRequest {
  return {
    id,
    title: id === 5 ? "Fix login" : `Change ${id}`,
    draft: false,
    state: PullRequestState.OPEN,
    repositoryId: "r1",
    repo: "web",
    author: "Ann",
    target: "main",
    source: `fix/${id}`,
    comments: 0,
    reviewers: [],
    updatedAt: new Date(now - 5 * 60_000).toISOString(),
    mine,
    awaitingMyVote: false,
    url: `https://example.test/${id}`,
  };
}

export interface Setup {
  fixture: ComponentFixture<InboxPage>;
  facade: ReviewFacade;
  footer: FooterStatus;
  list: HTMLElement;
  viewport: CdkVirtualScrollViewport;
}

export async function setup(): Promise<Setup> {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: PULL_REQUEST_SOURCE,
        useValue: (now: number) =>
          of(
            [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((id) =>
              pr(id, id % 2 === 0, now),
            ),
          ),
      },
      {
        provide: ConnectionSwitcher,
        useValue: switcherStub({ activeConnection: undefined }),
      },
    ],
  });
  const facade = TestBed.inject(ReviewFacade);
  const footer = TestBed.inject(FooterStatus);
  const fixture = TestBed.createComponent(InboxPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  const viewportDebug = fixture.debugElement.query(
    By.directive(CdkVirtualScrollViewport),
  );
  const viewport: unknown = viewportDebug.componentInstance;
  if (!(viewport instanceof CdkVirtualScrollViewport)) {
    throw new Error("no virtual viewport");
  }
  return {
    fixture,
    facade,
    footer,
    list: element(viewportDebug.nativeElement),
    viewport,
  };
}

// jsdom has no Element.scrollTo; the virtual list calls it from afterRender.
// Specs install this from beforeEach and call the returned restore in afterEach.
export function stubScrollTo(): () => void {
  const original = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "scrollTo",
  );
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value: vi.fn(),
  });
  return () => {
    if (original) {
      Object.defineProperty(HTMLElement.prototype, "scrollTo", original);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
    }
  };
}

export function key(
  target: EventTarget,
  init: KeyboardEventInit,
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}
