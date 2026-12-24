import { TestBed } from "@angular/core/testing";
import { DRAFT_DEBOUNCE_MS } from "./comment-composer.component";
import { createComposer } from "./comment-composer.testing";

beforeEach(() => {
  vi.useFakeTimers();
  TestBed.configureTestingModule({});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CommentComposerComponent drafts", () => {
  it("debounces draftChange by 250 ms and emits only the latest value", () => {
    const c = createComposer();
    c.type("He");
    vi.advanceTimersByTime(100);
    c.type("Hello");
    vi.advanceTimersByTime(DRAFT_DEBOUNCE_MS - 1);
    expect(c.drafts).toEqual([]);

    vi.advanceTimersByTime(1);
    TestBed.tick();
    expect(c.drafts).toEqual(["Hello"]);
  });

  it("flushes the pending draftChange once when destroyed", () => {
    const c = createComposer();
    c.type("Pending draft");
    c.fixture.destroy();
    expect(c.drafts).toEqual(["Pending draft"]);

    vi.advanceTimersByTime(DRAFT_DEBOUNCE_MS);
    TestBed.tick();
    expect(c.drafts).toEqual(["Pending draft"]);
  });

  it("emits nothing on destroy when no value is waiting", () => {
    const c = createComposer();
    c.type("Sent");
    vi.advanceTimersByTime(DRAFT_DEBOUNCE_MS);
    TestBed.tick();
    c.fixture.destroy();
    expect(c.drafts).toEqual(["Sent"]);
  });

  it("syncs external draft resets into the textarea", () => {
    const c = createComposer({ draft: "Initial" });
    expect(c.textarea().value).toBe("Initial");

    c.fixture.componentRef.setInput("draft", "");
    c.fixture.detectChanges();
    expect(c.textarea().value).toBe("");
  });
});

describe("CommentComposerComponent submit and cancel", () => {
  it("submits on Cmd+Enter and Ctrl+Enter and keeps the draft text", () => {
    const c = createComposer();
    c.type("Looks good");

    const meta = c.press({ key: "Enter", metaKey: true });
    expect(meta.defaultPrevented).toBe(true);
    expect(c.submissions).toEqual(["Looks good"]);
    expect(c.textarea().value).toBe("Looks good");

    const ctrl = c.press({ key: "Enter", ctrlKey: true });
    expect(ctrl.defaultPrevented).toBe(true);
    expect(c.submissions).toEqual(["Looks good", "Looks good"]);
  });

  it("ignores blank submit and disables Send when empty or whitespace", () => {
    const c = createComposer();
    expect(c.sendButton().getAttribute("aria-disabled")).toBe("true");

    c.type("   ");
    expect(c.sendButton().getAttribute("aria-disabled")).toBe("true");
    c.press({ key: "Enter", ctrlKey: true });
    expect(c.submissions).toEqual([]);
  });

  it("emits cancelled on Esc and stops propagation", () => {
    const c = createComposer({ draft: "WIP" });
    let bubbled = false;
    c.root.addEventListener("keydown", () => {
      bubbled = true;
    });

    const event = c.press({ key: "Escape" });
    expect(event.defaultPrevented).toBe(true);
    expect(bubbled).toBe(false);
    expect(c.cancels).toHaveLength(1);
  });

  it("disables Send while offline, keeps the draft, and never auto-sends on reconnect", () => {
    const c = createComposer({ draft: "Saved offline", offline: true });

    expect(c.sendButton().getAttribute("aria-disabled")).toBe("true");
    expect(c.root.querySelector(".offline-note")).not.toBeNull();
    c.press({ key: "Enter", metaKey: true });
    expect(c.submissions).toEqual([]);
    expect(c.textarea().value).toBe("Saved offline");

    c.fixture.componentRef.setInput("offline", false);
    c.fixture.detectChanges();
    vi.advanceTimersByTime(1000);

    expect(c.sendButton().getAttribute("aria-disabled")).toBeNull();
    expect(c.submissions).toEqual([]);
    expect(c.textarea().value).toBe("Saved offline");
  });
});

describe("CommentComposerComponent focus", () => {
  it("focuses the textarea once it is shown, as Monaco shows a view zone a frame late", () => {
    let shown = false;
    const present: DOMRectList = Object.assign([new DOMRect(0, 0, 10, 10)], {
      item: (index: number) => (index === 0 ? new DOMRect(0, 0, 10, 10) : null),
    });
    const absent: DOMRectList = Object.assign([], {
      item: () => null,
    });
    const rects = vi
      .spyOn(HTMLElement.prototype, "getClientRects")
      .mockImplementation(() => (shown ? present : absent));
    try {
      const c = createComposer({ autoFocus: true });
      c.fixture.detectChanges();
      expect(document.activeElement).not.toBe(c.textarea());
      shown = true;
      vi.advanceTimersToNextFrame();
      vi.advanceTimersToNextFrame();
      expect(document.activeElement).toBe(c.textarea());
    } finally {
      rects.mockRestore();
    }
  });
});
