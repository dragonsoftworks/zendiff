import { signal } from "@angular/core";
import { By } from "@angular/platform-browser";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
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
  const api = apiStub(reviewResponse());
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      // The page warms Monaco; these specs never show a diff, so it never loads.
      {
        provide: MonacoLoader,
        useValue: { load: () => new Promise(() => undefined) },
      },
      provideApi(api),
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
  return Object.assign(fixture, { api });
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

describe("ReviewPage viewed shortcut", () => {
  it("toggles Viewed of the selected file on v", async () => {
    const fixture = await setup();
    fixture.componentInstance["selectFile"]("a.ts");
    for (let i = 0; i < 20; i++) await Promise.resolve();

    const event = press("v");
    for (let i = 0; i < 5; i++) await Promise.resolve();

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.api.reviewSetViewed).toHaveBeenCalledTimes(1);
  });

  it("is ignored on the Overview", async () => {
    const fixture = await setup();

    press("v");
    await fixture.whenStable();

    expect(fixture.api.reviewSetViewed).not.toHaveBeenCalled();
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

describe("ReviewPage walk keeps focus in the files pane", () => {
  const paneFocused = (fixture: { nativeElement: HTMLElement }): boolean =>
    fixture.nativeElement
      .querySelector("app-files-pane")
      ?.contains(document.activeElement) === true;

  it.each(["ArrowDown", "ArrowUp", "j", "k"])(
    "moves focus into the pane on %s even when it started on an Overview button",
    async (key) => {
      const fixture = await setup();
      const root = fixture.nativeElement as HTMLElement;
      const outside = root.querySelector<HTMLElement>(
        "app-pr-overview button, app-pr-overview",
      );
      outside?.setAttribute("tabindex", "-1");
      outside?.focus();
      expect(paneFocused(fixture)).toBe(false);

      press(key);
      for (let i = 0; i < 20; i++) await Promise.resolve();
      fixture.detectChanges();
      for (let i = 0; i < 5; i++) await Promise.resolve();

      expect(paneFocused(fixture)).toBe(true);
      expect(root.querySelector("app-comment-composer")).toBeNull();
    },
  );
});

describe("ReviewPage filter shortcut", () => {
  it("focuses the file filter on / and Ctrl+K", async () => {
    const fixture = await setup();
    const filter = (fixture.nativeElement as HTMLElement).querySelector(
      "input.files-filter",
    ) as HTMLInputElement;

    const slash = press("/");
    expect(slash.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(filter);

    filter.blur();
    const ctrlK = new KeyboardEvent("keydown", {
      key: "k",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(ctrlK);
    expect(ctrlK.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(filter);
  });
});
