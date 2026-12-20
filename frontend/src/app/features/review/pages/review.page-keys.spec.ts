import { signal } from "@angular/core";
import { By } from "@angular/platform-browser";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { switcherStub } from "../data/review.testing";
import {
  apiStub,
  provideApi,
  reviewResponse,
} from "../data/review-page.testing";
import { DiffMode } from "../../../shared/ui/diff-editor/diff-editor.component";
import { ReviewPageFacade } from "../data/review-page.facade";
import { ReviewThreadActions } from "./review-page.thread-actions";
import { PrHeaderComponent } from "../ui/pr-header.component";
import { ReviewPage } from "./review.page";
import { MonacoLoader } from "../../../shared/ui/diff-editor/monaco-loader";

async function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      // The page warms Monaco; these specs never show a diff, so it never loads.
      {
        provide: MonacoLoader,
        useValue: { load: () => new Promise(() => undefined) },
      },
      provideApi(apiStub(reviewResponse())),
      {
        provide: ConnectionSwitcher,
        useValue: { ...switcherStub(), providers: signal([]) },
      },
    ],
  });
  const fixture = TestBed.createComponent(ReviewPage);
  fixture.componentRef.setInput("repositoryId", "r1");
  fixture.componentRef.setInput("id", "42");
  fixture.detectChanges();
  await fixture.whenStable();
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
  }
  await fixture.whenStable();
  return fixture;
}

function press(key: string): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
  });
  document.body.dispatchEvent(event);
  return event;
}

describe("ReviewPage open in browser", () => {
  it("opens the pull request web page through a plain anchor click on o", async () => {
    await setup();
    const hrefs: string[] = [];
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        hrefs.push(this.href);
      });
    try {
      const event = press("o");
      expect(event.defaultPrevented).toBe(true);
      expect(hrefs).toEqual(["https://example.test/7"]);
    } finally {
      click.mockRestore();
    }
  });
});

describe("ReviewPage diff mode", () => {
  it("starts in split mode and flips between unified and split on u", async () => {
    const fixture = await setup();
    const header = (): PrHeaderComponent =>
      fixture.debugElement.query(By.directive(PrHeaderComponent))
        .componentInstance as PrHeaderComponent;
    expect(header().mode()).toBe(DiffMode.Split);

    press("u");
    fixture.detectChanges();
    expect(header().mode()).toBe(DiffMode.Unified);

    press("u");
    fixture.detectChanges();
    expect(header().mode()).toBe(DiffMode.Split);
  });
});

describe("ReviewPage comment shortcut", () => {
  it("does nothing on c", async () => {
    const fixture = await setup();
    const actions = fixture.debugElement.injector.get(ReviewThreadActions);

    const event = press("c");
    fixture.detectChanges();

    expect(event.defaultPrevented).toBe(false);
    expect(actions.compose()).toBeUndefined();
    expect(fixture.componentInstance["overviewComposerOpen"]()).toBe(false);
  });
});
