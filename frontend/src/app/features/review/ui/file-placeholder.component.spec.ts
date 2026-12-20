import { TestBed } from "@angular/core/testing";
import { ChangeKind, FileContentKind } from "../data/file-content";
import { createFilePlaceholder } from "./file-placeholder.testing";

describe("FilePlaceholderComponent", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it("shows binary, added-binary, and deleted-binary states with locale-formatted sizes", () => {
    const modified = createFilePlaceholder({
      content: {
        kind: FileContentKind.BINARY,
        sizeBytes: 512,
        lineCount: 0,
      },
      changeKind: ChangeKind.MODIFY,
    });
    expect(modified.titleText()).toBe("Binary file");
    expect(modified.metaText()).toBe("512 B");

    const added = createFilePlaceholder({
      content: {
        kind: FileContentKind.BINARY,
        sizeBytes: 2560,
        lineCount: 0,
      },
      changeKind: ChangeKind.ADD,
    });
    expect(added.titleText()).toBe("Binary file added");
    expect(added.metaText()).toBe("2.5 KB");

    const deleted = createFilePlaceholder({
      content: {
        kind: FileContentKind.BINARY,
        sizeBytes: 2 * 1024 * 1024 + 512 * 1024,
        lineCount: 0,
      },
      changeKind: ChangeKind.DELETE,
    });
    expect(deleted.titleText()).toBe("Binary file deleted");
    expect(deleted.metaText()).toBe("2.5 MB");
  });

  it("shows size and line count for too-large files and emits loadAnyway", () => {
    const h = createFilePlaceholder({
      content: {
        kind: FileContentKind.TOO_LARGE,
        sizeBytes: 1_572_864,
        lineCount: 25_000,
      },
    });

    expect(h.metaText()).toBe("1.5 MB·25,000 lines");
    h.button("Load anyway")?.click();
    expect(h.loadAnywayCount()).toBe(1);

    h.fixture.componentRef.setInput("content", {
      kind: FileContentKind.TOO_LARGE,
      sizeBytes: 1_048_576,
      lineCount: 1,
    });
    h.fixture.detectChanges();
    expect(h.metaText()).toBe("1 MB·1 line");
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
      content: {
        kind: FileContentKind.TEXT,
        sizeBytes: 120,
        lineCount: 5,
        text: "hello",
      },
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
    expect(h.titleText()).toBe("Loading file…");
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
    expect(h.titleText()).toBe("Loading file…");

    vi.advanceTimersByTime(50);
    h.fixture.componentRef.setInput("loading", false);
    h.fixture.detectChanges();
    expect(h.titleText()).toBe("Loading file…");

    vi.advanceTimersByTime(249);
    h.fixture.detectChanges();
    expect(h.titleText()).toBe("Loading file…");

    vi.advanceTimersByTime(1);
    h.fixture.detectChanges();
    expect(h.section()).toBeNull();
  });
});
