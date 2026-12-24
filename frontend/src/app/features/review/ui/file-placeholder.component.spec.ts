import { TestBed } from "@angular/core/testing";
import reviewContent from "../../../../testing/recorded/reviewContent.json";
import { recorded } from "../../../../testing/recorded.testing";
import { FileContentKind } from "../data/review-ui.facade";
import type { FileContentResponse } from "../data/review-ui.facade";
import { createFilePlaceholder } from "./file-placeholder.testing";

describe("FilePlaceholderComponent", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it("emits loadAnyway for too-large files", () => {
    const h = createFilePlaceholder({
      content: {
        ...recorded<FileContentResponse>(reviewContent),
        kind: FileContentKind.TOO_LARGE,
        sizeBytes: 1_572_864,
        lineCount: 25_000,
      },
    });

    h.button("Load anyway")?.click();
    expect(h.loadAnywayCount()).toBe(1);
  });
});

describe("FilePlaceholderComponent error and text states", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it("shows load error with optional expandable detail and emits retry", () => {
    const h = createFilePlaceholder({
      error: "Could not load file contents.",
      errorDetail: "HTTP 502 · x-vss-activityid: abc-123",
    });

    expect(h.titleText()).toBe("Could not load file contents.");
    expect(h.errorDetailPre()?.textContent).toContain("HTTP 502");
    h.button("Retry")?.click();
    expect(h.retryCount()).toBe(1);
  });

  it("hides placeholder for TEXT content", () => {
    const h = createFilePlaceholder({
      content: recorded<FileContentResponse>(reviewContent),
    });

    expect(h.section()).toBeNull();
  });
});

describe("FilePlaceholderComponent loading timing", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits 150 ms before showing loading, holds 300 ms, and shows slow hint after 3 s", () => {
    const h = createFilePlaceholder({ loading: true });
    expect(h.section()).toBeNull();

    vi.advanceTimersByTime(149);
    h.fixture.detectChanges();
    expect(h.section()).toBeNull();

    vi.advanceTimersByTime(1);
    h.fixture.detectChanges();
    expect(h.section()?.getAttribute("aria-label")).toBe("Loading file");
    expect(h.detailText()).toBe("");

    vi.advanceTimersByTime(2850);
    h.fixture.detectChanges();
    expect(h.detailText()).toContain("taking longer than expected");

    h.fixture.componentRef.setInput("loading", false);
    h.fixture.detectChanges();
    expect(h.section()).toBeNull();
  });

  it("holds the loading indicator for at least 300 ms once shown", () => {
    const h = createFilePlaceholder({ loading: true });
    vi.advanceTimersByTime(150);
    h.fixture.detectChanges();
    expect(h.section()?.getAttribute("aria-label")).toBe("Loading file");

    vi.advanceTimersByTime(50);
    h.fixture.componentRef.setInput("loading", false);
    h.fixture.detectChanges();
    expect(h.section()?.getAttribute("aria-label")).toBe("Loading file");

    vi.advanceTimersByTime(249);
    h.fixture.detectChanges();
    expect(h.section()?.getAttribute("aria-label")).toBe("Loading file");

    vi.advanceTimersByTime(1);
    h.fixture.detectChanges();
    expect(h.section()).toBeNull();
  });
});
