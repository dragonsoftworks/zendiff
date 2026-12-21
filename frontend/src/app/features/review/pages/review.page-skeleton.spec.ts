import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { Subject } from "rxjs";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { MonacoLoader } from "../../../shared/ui/diff-editor/monaco-loader";
import { switcherStub } from "../data/review.testing";
import {
  apiStub,
  provideApi,
  reviewResponse,
  settle,
} from "../data/review-page.testing";
import { ReviewPage } from "./review.page";

describe("ReviewPage loading skeleton", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows one skeleton while the pull request loads and none after", async () => {
    const api = apiStub(reviewResponse());
    const pending = new Subject<ReturnType<typeof reviewResponse>>();
    api.reviewGet.mockReturnValue(pending as never);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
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
    await settle();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector(".header-skeleton")).not.toBeNull();
    expect(el.querySelector(".files-skeleton")).not.toBeNull();
    expect(el.querySelector(".overview-skeleton")).not.toBeNull();
    expect(el.textContent).not.toContain("Loading pull request…");

    pending.next(reviewResponse());
    pending.complete();
    await settle();
    fixture.detectChanges();

    expect(el.querySelector(".header-skeleton")).toBeNull();
    expect(el.querySelector(".files-skeleton")).toBeNull();
    expect(el.querySelector(".overview-skeleton")).toBeNull();
    expect(el.querySelector("app-pr-header")).not.toBeNull();
  });
});
