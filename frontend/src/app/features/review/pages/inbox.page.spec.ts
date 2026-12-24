import { Router } from "@angular/router";
import { CdkVirtualScrollViewport } from "@angular/cdk/scrolling";
import { getDebugNode, signal } from "@angular/core";
import { MatTooltip } from "@angular/material/tooltip";
import { TestBed } from "@angular/core/testing";
import type { ComponentFixture } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { of } from "rxjs";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { PULL_REQUEST_SOURCE, ReviewDecision } from "../data/review.facade";
import type { PullRequest, Reviewer } from "../data/review.facade";
import recordedReview from "../../../../testing/recorded/reviewGet.json";
import { recorded } from "../../../../testing/recorded.testing";
import { InboxPage } from "./inbox.page";
import { pr, setup, stubScrollTo } from "./inbox.page.testing";

let restoreScrollTo: () => void;
beforeEach(() => {
  restoreScrollTo = stubScrollTo();
});
afterEach(() => {
  restoreScrollTo();
});

function queryHtml(root: ParentNode, selector: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(selector);
  if (el === null) throw new Error(`missing ${selector}`);
  return el;
}

function queryAnchor(root: ParentNode, selector: string): HTMLAnchorElement {
  const el = root.querySelector(selector);
  if (!(el instanceof HTMLAnchorElement)) {
    throw new Error(`missing ${selector}`);
  }
  return el;
}

function queryInput(root: ParentNode, selector: string): HTMLInputElement {
  const el = root.querySelector(selector);
  if (!(el instanceof HTMLInputElement)) {
    throw new Error(`missing ${selector}`);
  }
  return el;
}

function queryAll(root: ParentNode, selector: string): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(selector));
}

function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`missing item ${index}`);
  return item;
}

function viewportOf(
  fixture: ComponentFixture<InboxPage>,
): CdkVirtualScrollViewport {
  const viewport: unknown = fixture.debugElement.query(
    By.directive(CdkVirtualScrollViewport),
  ).componentInstance;
  if (!(viewport instanceof CdkVirtualScrollViewport)) {
    throw new Error("missing viewport");
  }
  return viewport;
}

describe("InboxPage", () => {
  it("narrows the rows as the filter text is typed", async () => {
    const { fixture, facade } = await setup();
    const input = queryInput(fixture.nativeElement, "input");
    input.value = "login";
    input.dispatchEvent(new Event("input"));
    expect(facade.rows().map((row) => row.id)).toEqual([5]);
  });

  it("switches the quick filter with the toggle and exposes an h1 heading", async () => {
    const { fixture, facade } = await setup();
    expect(fixture.nativeElement.querySelector("h1")?.textContent).toContain(
      "Open pull requests (10)",
    );
    const toggles = queryAll(fixture.nativeElement, "[role='tab']");
    at(toggles, 1).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(facade.rows().map((row) => row.id)).toEqual([2, 4, 6, 8, 10]);
    at(toggles, 0).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(facade.rows()).toHaveLength(10);
  });

  it("selects a clicked row and renders a plain external anchor without target", async () => {
    const { fixture, facade, list, viewport } = await setup();
    vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);
    viewport.checkViewportSize();
    fixture.detectChanges();
    const focus = vi.spyOn(list, "focus");
    const row = at(queryAll(fixture.nativeElement, ".row"), 2);
    const link = queryAnchor(row, "a.open-link");
    expect(link.getAttribute("href")).toBe("https://example.test/3");
    expect(link.hasAttribute("target")).toBe(false);
    expect(link.getAttribute("aria-label")).toBe(
      "Open pull request #3 in browser",
    );
    const press = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
    const open = queryHtml(row, "button.row-open");
    open.dispatchEvent(press);
    open.click();
    expect(press.defaultPrevented).toBe(false);
    expect(focus).not.toHaveBeenCalled();
    expect(facade.selectedId()).toBe(3);
  });
});

describe("InboxPage quick filter", () => {
  it("marks only the selected quick filter as selected", async () => {
    const { fixture } = await setup();
    const tabs = (): HTMLElement[] =>
      queryAll(fixture.nativeElement, "[role='tab']");
    at(tabs(), 1).click();
    fixture.detectChanges();
    expect(tabs().map((tab) => tab.getAttribute("aria-selected"))).toEqual(
      tabs().map((_, i) => String(i === 1)),
    );
  });
});

describe("InboxPage external link", () => {
  it("sends the link to the system browser without opening the row", async () => {
    const { fixture, viewport } = await setup();
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    viewport.checkViewportSize();
    fixture.detectChanges();
    const link = queryAnchor(fixture.nativeElement, "a.open-link");
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click");
    const opened = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(opened);
    expect(opened.defaultPrevented).toBe(true);
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    anchorClick.mockRestore();
  });
});

describe("InboxPage row click", () => {
  it("opens the review of the clicked row", async () => {
    const { fixture, viewport } = await setup();
    viewport.checkViewportSize();
    fixture.detectChanges();
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    at(queryAll(fixture.nativeElement, "button.row-open"), 1).click();
    expect(navigate).toHaveBeenCalledWith(["/review", "r1", 2]);
  });
});

async function renderRepoTagInbox() {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: PULL_REQUEST_SOURCE,
        useValue: (now: number) =>
          of([
            { ...pr(1, true, now), repo: "api" },
            { ...pr(2, false, now), repo: "my service" },
          ]),
      },
      {
        provide: ConnectionSwitcher,
        useValue: {
          activeId: signal("c1"),
          activeName: signal("Acme"),
          activeProviderName: signal("Azure DevOps"),
          activeConnection: signal(undefined),
          revision: signal(0),
          loading: signal(false),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(InboxPage);
  fixture.detectChanges();
  await fixture.whenStable();
  const viewport = viewportOf(fixture);
  viewport.checkViewportSize();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe("InboxPage repo tag button", () => {
  it("labels each repo tag button with its repo", async () => {
    const fixture = await renderRepoTagInbox();
    const buttons = queryAll(fixture.nativeElement, "button[dswTag]");
    expect(buttons[0]?.getAttribute("aria-label")).toBe("Filter by repo api");
    expect(buttons[1]?.getAttribute("aria-label")).toBe(
      "Filter by repo my service",
    );
  });

  it("sets repo filter without navigating or moving focus, keeping other text and quoting spaces", async () => {
    const fixture = await renderRepoTagInbox();
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    const input = queryInput(fixture.nativeElement, "input");
    const focusInput = vi.spyOn(input, "focus");
    const list = queryHtml(fixture.nativeElement, "[role='listbox']");
    const focusList = vi.spyOn(list, "focus");
    const buttons = queryAll(fixture.nativeElement, "button[dswTag]");

    const facade = TestBed.inject(
      (await import("../data/review.facade")).ReviewFacade,
    );
    facade.setText("author:ann repo:old");
    buttons[1]?.click();
    fixture.detectChanges();
    expect(facade.text()).toBe('author:ann repo:"my service"');
    expect(navigate).not.toHaveBeenCalled();
    expect(focusInput).not.toHaveBeenCalled();
    expect(focusList).not.toHaveBeenCalled();
  });
});

describe("InboxPage formatting", () => {
  it("formats counts with DecimalPipe in the inbox header and comment count", async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PULL_REQUEST_SOURCE,
          useValue: (now: number) =>
            of(
              Array.from({ length: 1000 }, (_, i) => ({
                ...pr(i + 1, true, now),
                comments: i === 0 ? 1234 : 0,
              })),
            ),
        },
        {
          provide: ConnectionSwitcher,
          useValue: {
            activeId: signal("c1"),
            activeName: signal("Acme"),
            activeProviderName: signal("Azure DevOps"),
            activeConnection: signal(undefined),
            revision: signal(0),
            loading: signal(false),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(InboxPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const viewport = viewportOf(fixture);
    viewport.checkViewportSize();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("h1")?.textContent).toContain(
      "Open pull requests (1,000)",
    );
    expect(
      fixture.nativeElement.querySelector("[role='tab']")?.textContent,
    ).toContain("(1,000)");
    expect(fixture.nativeElement.textContent).toContain("1,234 comments");
  });
});

async function renderSingleRow(
  makeItem: (now: number) => PullRequest,
): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: PULL_REQUEST_SOURCE,
        useValue: (now: number) => of([makeItem(now)]),
      },
      {
        provide: ConnectionSwitcher,
        useValue: {
          activeId: signal("c1"),
          activeName: signal("Acme"),
          activeProviderName: signal("Azure DevOps"),
          activeConnection: signal(undefined),
          revision: signal(0),
          loading: signal(false),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(InboxPage);
  fixture.detectChanges();
  await fixture.whenStable();
  const viewport = viewportOf(fixture);
  viewport.checkViewportSize();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return queryHtml(fixture.nativeElement, ".row");
}

describe("InboxPage row metadata", () => {
  it("shows relative updated label and reviewer decision summary in row metadata", async () => {
    const { pullRequest: sample } = recorded<{ pullRequest: Reviewer }>(
      recordedReview,
    );
    const { pullRequest: person } = recorded<{
      pullRequest: Reviewer["identity"];
    }>(recordedReview);
    const reviewers: Reviewer[] = [
      {
        ...sample,
        identity: { ...person, id: "u1", displayName: "Ann", isGroup: false },
        isRequired: true,
        decision: ReviewDecision.APPROVE,
      },
      {
        ...sample,
        identity: { ...person, id: "u2", displayName: "Ann", isGroup: false },
        isRequired: false,
        decision: ReviewDecision.WAIT,
      },
    ];
    const row = await renderSingleRow((now) => ({
      ...pr(1, true, now),
      comments: 2,
      reviewers,
    }));
    const age = queryHtml(row, ".age");
    expect(age.textContent?.trim()).toBe("5m");
    expect(age.getAttribute("title")).toBe("Updated 5m ago");
    const reviewersEl = queryHtml(row, ".reviewers");
    expect(reviewersEl.hasAttribute("title")).toBe(false);
    expect(getDebugNode(reviewersEl)?.injector.get(MatTooltip).message).toBe(
      "1 approved, 1 waiting, 1 required",
    );
    expect(
      reviewersEl.querySelector(".decision-approved")?.textContent?.trim(),
    ).toBe("1");
    expect(
      reviewersEl.querySelector(".decision-waiting")?.textContent?.trim(),
    ).toBe("1");
  });
});

describe("InboxPage own decision and unsafe url", () => {
  it("shows the current user's decision icon and hides the open link without a safe url", async () => {
    const row = await renderSingleRow((now) => ({
      ...pr(1, true, now),
      myDecision: ReviewDecision.REJECT,
      url: undefined,
    }));
    const mine = queryHtml(row, ".my-decision");
    expect(mine.getAttribute("title")).toBe("You rejected");
    expect(mine.querySelector(".decision-rejected")).not.toBeNull();
    expect(row.querySelector(".open-link")).toBeNull();
  });

  it("shows no decision icon when the user has not decided", async () => {
    const row = await renderSingleRow((now) => pr(1, true, now));
    expect(row.querySelector(".my-decision")).toBeNull();
  });

  it("shows the approved icon for an approval and nothing after a reset", async () => {
    const approved = await renderSingleRow((now) => ({
      ...pr(1, true, now),
      myDecision: ReviewDecision.APPROVE,
    }));
    expect(approved.querySelector(".decision-approved")).not.toBeNull();
    document.body.replaceChildren();
    TestBed.resetTestingModule();
    const reset = await renderSingleRow((now) => ({
      ...pr(1, true, now),
      myDecision: ReviewDecision.RESET,
    }));
    expect(reset.querySelector(".my-decision svg")).toBeNull();
  });
});
