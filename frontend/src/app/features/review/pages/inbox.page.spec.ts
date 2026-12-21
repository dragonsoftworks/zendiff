import { Router } from "@angular/router";
import { CdkVirtualScrollViewport } from "@angular/cdk/scrolling";
import { getDebugNode, signal } from "@angular/core";
import { MatTooltip } from "@angular/material/tooltip";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { of } from "rxjs";
import { ConnectionSwitcher } from "../../../core/connections/connection-switcher";
import { PULL_REQUEST_SOURCE, ReviewDecision } from "../data/review.facade";
import type { PullRequest } from "../data/review.facade";
import { InboxPage } from "./inbox.page";
import { pr, setup, stubScrollTo } from "./inbox.page.testing";

let restoreScrollTo: () => void;
beforeEach(() => {
  restoreScrollTo = stubScrollTo();
});
afterEach(() => {
  restoreScrollTo();
});

describe("InboxPage", () => {
  it("narrows the rows as the filter text is typed", async () => {
    const { fixture, facade } = await setup();
    const input = fixture.nativeElement.querySelector(
      "input",
    ) as HTMLInputElement;
    input.value = "login";
    input.dispatchEvent(new Event("input"));
    expect(facade.rows().map((row) => row.id)).toEqual([5]);
  });

  it("switches the quick filter with the toggle and exposes an h1 heading", async () => {
    const { fixture, facade } = await setup();
    expect(fixture.nativeElement.querySelector("h1")?.textContent).toContain(
      "Open pull requests (10)",
    );
    const toggles = fixture.nativeElement.querySelectorAll(
      "mat-button-toggle button",
    ) as NodeListOf<HTMLButtonElement>;
    toggles[1]?.click();
    fixture.detectChanges();
    expect(facade.rows().map((row) => row.id)).toEqual([2, 4, 6, 8, 10]);
    toggles[0]?.click();
    expect(facade.rows()).toHaveLength(10);
  });

  it("marks only the selected quick filter with our own class for the light outline", async () => {
    const { fixture } = await setup();
    const hosts = (): HTMLElement[] =>
      Array.from(fixture.nativeElement.querySelectorAll("mat-button-toggle"));
    (hosts()[1]?.querySelector("button") as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(hosts().map((h) => h.classList.contains("quick-selected"))).toEqual(
      hosts().map((_, i) => i === 1),
    );
  });

  it("selects a clicked row and renders a plain external anchor without target", async () => {
    const { fixture, facade, list, viewport } = await setup();
    vi.spyOn(TestBed.inject(Router), "navigate").mockResolvedValue(true);
    viewport.checkViewportSize();
    fixture.detectChanges();
    const focus = vi.spyOn(list, "focus");
    const row = fixture.nativeElement.querySelectorAll(
      ".row",
    )[2] as HTMLElement;
    const link = row.querySelector("a.open-link") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("https://example.test/3");
    expect(link.hasAttribute("target")).toBe(false);
    expect(link.getAttribute("aria-label")).toBe(
      "Open pull request #3 in browser",
    );
    const press = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
    row.dispatchEvent(press);
    row.click();
    expect(press.defaultPrevented).toBe(false);
    expect(focus).not.toHaveBeenCalled();
    expect(facade.selectedId()).toBe(3);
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
    const link = fixture.nativeElement.querySelector(
      "a.open-link",
    ) as HTMLAnchorElement;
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
    const row = fixture.nativeElement.querySelectorAll(
      ".row",
    )[1] as HTMLElement;
    row.click();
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
  const viewport = fixture.debugElement.query(
    By.directive(CdkVirtualScrollViewport),
  ).componentInstance as CdkVirtualScrollViewport;
  viewport.checkViewportSize();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe("InboxPage repo tag button", () => {
  it("labels each repo tag button with its repo", async () => {
    const fixture = await renderRepoTagInbox();
    const buttons = fixture.nativeElement.querySelectorAll(
      "button.tag-button",
    ) as NodeListOf<HTMLButtonElement>;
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
    const input = fixture.nativeElement.querySelector(
      "input",
    ) as HTMLInputElement;
    const focusInput = vi.spyOn(input, "focus");
    const list = fixture.nativeElement.querySelector(
      "[role='listbox']",
    ) as HTMLElement;
    const focusList = vi.spyOn(list, "focus");
    const buttons = fixture.nativeElement.querySelectorAll(
      "button.tag-button",
    ) as NodeListOf<HTMLButtonElement>;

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
    const viewport = fixture.debugElement.query(
      By.directive(CdkVirtualScrollViewport),
    ).componentInstance as CdkVirtualScrollViewport;
    viewport.checkViewportSize();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("h1")?.textContent).toContain(
      "Open pull requests (1,000)",
    );
    expect(
      fixture.nativeElement.querySelector("mat-button-toggle")?.textContent,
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
  const viewport = fixture.debugElement.query(
    By.directive(CdkVirtualScrollViewport),
  ).componentInstance as CdkVirtualScrollViewport;
  viewport.checkViewportSize();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement.querySelector(".row") as HTMLElement;
}

describe("InboxPage row metadata", () => {
  it("shows relative updated label and reviewer decision summary in row metadata", async () => {
    const ann = { id: "u1", displayName: "Ann", isGroup: false };
    const row = await renderSingleRow((now) => ({
      ...pr(1, true, now),
      comments: 2,
      reviewers: [
        { identity: ann, isRequired: true, decision: ReviewDecision.APPROVE },
        { identity: { ...ann, id: "u2" }, decision: ReviewDecision.WAIT },
      ],
    }));
    const age = row.querySelector(".age") as HTMLElement;
    expect(age.textContent?.trim()).toBe("5m");
    expect(age.getAttribute("title")).toBe("Updated 5m ago");
    const reviewers = row.querySelector(".reviewers") as HTMLElement;
    expect(reviewers.hasAttribute("title")).toBe(false);
    expect(getDebugNode(reviewers)?.injector.get(MatTooltip).message).toBe(
      "1 approved, 1 waiting, 1 required",
    );
    expect(
      reviewers.querySelector(".decision-approved")?.textContent?.trim(),
    ).toBe("1");
    expect(
      reviewers.querySelector(".decision-waiting")?.textContent?.trim(),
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
    const mine = row.querySelector(".my-decision") as HTMLElement;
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
