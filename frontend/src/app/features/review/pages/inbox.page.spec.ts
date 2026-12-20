import { CdkVirtualScrollViewport } from "@angular/cdk/scrolling";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { of } from "rxjs";
import { ConnectionSwitcher } from "../../../core/shell/connection-switcher";
import { PULL_REQUEST_SOURCE, ReviewDecision } from "../data/review.facade";
import type { PullRequest } from "../data/review.facade";
import { InboxPage } from "./inbox.page";
import { pr, setup } from "./inbox.page.testing";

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

function withStubbedScrollTo(run: () => Promise<void>): Promise<void> {
  const original = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "scrollTo",
  );
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value: vi.fn(),
  });
  return run().finally(() => {
    if (original) {
      Object.defineProperty(HTMLElement.prototype, "scrollTo", original);
    } else {
      delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo;
    }
  });
}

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
    await withStubbedScrollTo(async () => {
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
    await withStubbedScrollTo(async () => {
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
      expect(age.getAttribute("aria-label")).toBe("Updated 5m ago");
      const reviewers = row.querySelector(".reviewers") as HTMLElement;
      expect(reviewers.getAttribute("aria-label")).toBe(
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
});

describe("InboxPage own decision and unsafe url", () => {
  it("shows the current user's decision icon and hides the open link without a safe url", async () => {
    await withStubbedScrollTo(async () => {
      const row = await renderSingleRow((now) => ({
        ...pr(1, true, now),
        myDecision: ReviewDecision.REJECT,
        url: undefined,
      }));
      const mine = row.querySelector(".my-decision") as HTMLElement;
      expect(mine.getAttribute("aria-label")).toBe("You rejected");
      expect(mine.querySelector(".decision-rejected")).not.toBeNull();
      expect(row.querySelector(".open-link")).toBeNull();
    });
  });

  it("shows no decision icon when the user has not decided", async () => {
    await withStubbedScrollTo(async () => {
      const row = await renderSingleRow((now) => pr(1, true, now));
      expect(row.querySelector(".my-decision")).toBeNull();
    });
  });

  it("shows the approved icon for an approval and nothing after a reset", async () => {
    await withStubbedScrollTo(async () => {
      const approved = await renderSingleRow((now) => ({
        ...pr(1, true, now),
        myDecision: ReviewDecision.APPROVE,
      }));
      expect(approved.querySelector(".decision-approved")).not.toBeNull();
    });
    document.body.replaceChildren();
    TestBed.resetTestingModule();
    await withStubbedScrollTo(async () => {
      const reset = await renderSingleRow((now) => ({
        ...pr(1, true, now),
        myDecision: ReviewDecision.RESET,
      }));
      expect(reset.querySelector(".my-decision svg")).toBeNull();
    });
  });
});
