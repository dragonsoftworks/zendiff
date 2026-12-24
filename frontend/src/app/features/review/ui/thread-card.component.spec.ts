import { TestBed } from "@angular/core/testing";
import { ThreadStatus } from "../data/review-ui.facade";
import {
  BASE_TIME,
  BASE_TIME_MS,
  makeComment,
  makeIdentity,
  makeThread,
} from "../data/threads.testing";
import { DRAFT_DEBOUNCE_MS } from "./comment-composer.component";
import { createThreadCard } from "./thread-card.testing";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(BASE_TIME_MS + 3_600_000);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ThreadCardComponent display", () => {
  it("shows relative time from CLOCK, markdown mentions, and indented replies", () => {
    const mentionId = "abcdef01-2345-6789-abcd-ef0123456789";
    const h = createThreadCard({
      mentions: { [mentionId]: "Bob Jones" },
      thread: makeThread({
        comments: [
          makeComment({
            id: "c1",
            body: `Ping @<${mentionId}>`,
            createdAt: BASE_TIME,
          }),
          makeComment({
            id: "c2",
            parentId: "c1",
            author: makeIdentity({ id: mentionId, displayName: "Bob Jones" }),
            body: "On it.",
            createdAt: "2026-12-20T10:30:00.000Z",
          }),
        ],
      }),
    });

    expect(h.root.querySelector(".header .time")?.textContent?.trim()).toBe(
      "1h ago",
    );
    expect(h.root.textContent).toContain("@Bob Jones");
    const replyEl = h.root.querySelector('[data-comment-id="c2"]');
    expect(replyEl?.classList.contains("reply")).toBe(true);
  });

  it("hides status and reply controls when capability flags are false", () => {
    const h = createThreadCard({
      thread: makeThread(),
      canReply: false,
      canSetStatus: false,
    });

    expect(h.root.querySelector(".status-trigger")).toBeNull();
    expect(h.root.querySelector(".reply-trigger")).toBeNull();
  });

  it("renders system threads compactly and never shows status or reply controls", () => {
    const h = createThreadCard({
      thread: makeThread({
        resolvable: false,
        comments: [
          makeComment({ body: "Alice pushed 2 commits.", system: true }),
        ],
      }),
      canReply: true,
      canSetStatus: true,
    });

    expect(h.root.querySelector('[data-system="true"]')).not.toBeNull();
    expect(h.root.querySelector(".author")).toBeNull();
    expect(h.root.querySelector('[data-system="true"]')?.textContent).toContain(
      "Alice pushed 2 commits.",
    );
    expect(h.root.querySelector(".status-trigger")).toBeNull();
    expect(h.root.querySelector(".reply-trigger")).toBeNull();
  });
});

describe("ThreadCardComponent collapse and status", () => {
  it("collapses resolved and won't-fix threads to a summary and expands on toggle", () => {
    const h = createThreadCard({
      thread: makeThread({ status: ThreadStatus.RESOLVED }),
      outdated: true,
    });

    const toggle = h.root.querySelector<HTMLButtonElement>(".summary-toggle");
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    expect(h.root.querySelector(".badge.outdated")?.textContent?.trim()).toBe(
      "Outdated",
    );
    expect(h.root.querySelector(".comments")).toBeNull();

    toggle?.click();
    h.fixture.detectChanges();
    expect(h.root.querySelector(".comments")).not.toBeNull();
    expect(
      h.root.querySelector(".collapse-btn")?.getAttribute("aria-expanded"),
    ).toBe("true");

    h.setThread(makeThread({ status: ThreadStatus.WONT_FIX }));
    const nextToggle =
      h.root.querySelector<HTMLButtonElement>(".summary-toggle");
    expect(nextToggle?.tagName).toBe("BUTTON");
    expect(nextToggle?.textContent).toContain("Won't fix");
    expect(h.root.querySelector(".comments")).toBeNull();

    nextToggle?.click();
    h.fixture.detectChanges();
    expect(h.root.querySelector(".comments")).not.toBeNull();
  });

  it("emits statusChange from the status menu when canSetStatus is true", () => {
    const h = createThreadCard({
      thread: makeThread({ status: ThreadStatus.OPEN }),
      canSetStatus: true,
      statusOptions: [ThreadStatus.OPEN, ThreadStatus.RESOLVED],
    });

    h.root.querySelector<HTMLButtonElement>(".status-trigger")?.click();
    h.fixture.detectChanges();

    const menuButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    );
    const resolveBtn = menuButtons.find((b) =>
      b.textContent?.includes("Resolved"),
    );
    resolveBtn?.click();
    h.fixture.detectChanges();

    expect(h.statuses).toEqual([ThreadStatus.RESOLVED]);
  });
});

describe("ThreadCardComponent optimistic states", () => {
  it("shows Sending… when pending and disables the status trigger", () => {
    const h = createThreadCard({
      thread: makeThread({ pending: true }),
      canSetStatus: true,
    });

    expect(h.root.querySelector(".badge.pending")?.textContent?.trim()).toBe(
      "Sending…",
    );
    expect(
      h.root.querySelector(".status-trigger")?.getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("shows inline error with Retry and keeps the reply draft text", () => {
    const h = createThreadCard({
      thread: makeThread(),
      canReply: true,
      replyDraft: "Keep this text",
    });

    const textarea = h.root.querySelector<HTMLTextAreaElement>("textarea");
    expect(textarea?.value).toBe("Keep this text");

    textarea?.dispatchEvent(new Event("input", { bubbles: true }));
    vi.advanceTimersByTime(DRAFT_DEBOUNCE_MS);
    TestBed.tick();
    expect(h.drafts).toEqual(["Keep this text"]);

    h.root.querySelector<HTMLButtonElement>(".send-btn")?.click();
    expect(h.replies).toEqual(["Keep this text"]);

    h.setThread(makeThread({ error: "Network error — could not post reply." }));
    expect(h.root.querySelector('[role="alert"]')?.textContent).toContain(
      "Network error",
    );
    expect(h.root.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "Keep this text",
    );

    h.root.querySelector<HTMLButtonElement>(".retry-btn")?.click();
    expect(h.retries).toHaveLength(1);
  });
});
