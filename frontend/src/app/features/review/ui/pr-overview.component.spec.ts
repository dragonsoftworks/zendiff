import { ThreadStatus } from "../data/threads";
import { BASE_TIME_MS, makeComment, makeThread } from "../data/threads.testing";
import { createPrOverview, makePrThread } from "./pr-overview.testing";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(BASE_TIME_MS + 3_600_000);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PrOverviewComponent description and filtering", () => {
  it("renders markdown description with mentions and shows an empty note when blank", () => {
    const mentionId = "12345678-1234-1234-1234-123456789abc";
    const h = createPrOverview({
      description: `cc @<${mentionId}> — **ready**`,
      mentions: { [mentionId]: "Carol" },
    });

    expect(h.root.querySelector("app-markdown")?.textContent).toContain(
      "@Carol",
    );
    expect(
      h.root.querySelector("app-markdown strong")?.textContent?.trim(),
    ).toBe("ready");

    h.setInputs({ description: "   " });
    expect(h.root.querySelector("app-markdown")).toBeNull();
    expect(h.root.querySelector(".description-body")?.textContent?.trim()).toBe(
      "No description provided.",
    );
  });

  it("shows only PR-level threads and filters them with thread-scope-filter", () => {
    const h = createPrOverview({
      threads: [
        makePrThread({
          id: "pr-open",
          status: ThreadStatus.OPEN,
          comments: [makeComment({ body: "Open PR note" })],
        }),
        makePrThread({
          id: "pr-done",
          status: ThreadStatus.RESOLVED,
          comments: [makeComment({ body: "Resolved PR note" })],
        }),
        makeThread({
          id: "line-thread",
          comments: [makeComment({ body: "Should stay hidden" })],
        }),
      ],
    });

    expect(h.root.querySelectorAll("app-thread-card")).toHaveLength(1);
    expect(h.root.textContent).toContain("Open PR note");
    expect(h.root.textContent).not.toContain("Should stay hidden");

    const scopeButtons = Array.from(
      h.root.querySelectorAll<HTMLButtonElement>(".scope-btn"),
    );
    expect(
      scopeButtons.map((b) => b.textContent?.trim().replace(/\s+/g, " ")),
    ).toEqual(["Active (1)", "Resolved (1)", "All (2)"]);

    scopeButtons[1]?.click();
    h.fixture.detectChanges();
    expect(h.root.querySelectorAll("app-thread-card")).toHaveLength(1);
    expect(h.root.textContent).not.toContain("Open PR note");

    scopeButtons[2]?.click();
    h.fixture.detectChanges();
    expect(h.root.querySelectorAll("app-thread-card")).toHaveLength(2);
  });
});

describe("PrOverviewComponent new thread composer", () => {
  it("gates the new PR-level thread composer on canComment and forwards submit/retry with draft intact", () => {
    const h = createPrOverview({
      canComment: false,
      composerOpen: true,
    });

    expect(h.root.querySelector(".new-thread-btn")).toBeNull();
    expect(h.root.querySelector(".new-thread-composer")).toBeNull();

    h.setInputs({ canComment: true, composerOpen: false });
    h.root.querySelector<HTMLButtonElement>(".new-thread-btn")?.click();
    h.fixture.detectChanges();

    const textarea = h.root.querySelector<HTMLTextAreaElement>(
      ".new-thread-composer textarea",
    );
    expect(textarea).not.toBeNull();

    h.setInputs({
      newThreadDraft: "Overall looks clean",
      newThreadError: "Failed to post comment.",
    });
    h.root
      .querySelector<HTMLButtonElement>(".new-thread-composer .send-btn")
      ?.click();
    expect(h.newThreads).toEqual(["Overall looks clean"]);

    expect(
      h.root.querySelector(".new-thread-composer [role='alert']")?.textContent,
    ).toContain("Failed to post comment.");
    expect(
      h.root.querySelector<HTMLTextAreaElement>(".new-thread-composer textarea")
        ?.value,
    ).toBe("Overall looks clean");

    h.root
      .querySelector<HTMLButtonElement>(".new-thread-composer .retry-btn")
      ?.click();
    expect(h.newThreadRetries).toHaveLength(1);
  });
});

describe("PrOverviewComponent thread events", () => {
  it("forwards reply, statusChange, and retry events with threadId", () => {
    const h = createPrOverview({
      threads: [makePrThread({ id: "t-42", status: ThreadStatus.OPEN })],
      canReply: true,
      canSetStatus: true,
      replyDrafts: { "t-42": "Thanks!" },
    });

    h.root
      .querySelector<HTMLButtonElement>("app-thread-card .send-btn")
      ?.click();
    expect(h.replies).toEqual([{ threadId: "t-42", body: "Thanks!" }]);

    h.root
      .querySelector<HTMLButtonElement>("app-thread-card .status-trigger")
      ?.click();
    h.fixture.detectChanges();
    const resolveItem = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    ).find((b) => b.textContent?.includes("Resolved"));
    resolveItem?.click();
    expect(h.statusChanges).toEqual([
      { threadId: "t-42", status: ThreadStatus.RESOLVED },
    ]);

    h.setInputs({
      threads: [makePrThread({ id: "t-42", error: "Failed" })],
    });
    h.root
      .querySelector<HTMLButtonElement>("app-thread-card .retry-btn")
      ?.click();
    expect(h.retries).toEqual(["t-42"]);
  });
});
