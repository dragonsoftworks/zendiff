import { TestBed } from "@angular/core/testing";
import { ChangeKind } from "../data/file-content";
import { FileClass } from "../data/changed-files";
import type { FileGroup } from "../data/changed-files";
import { FilesPaneComponent } from "./files-pane.component";

function setup(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(FilesPaneComponent);
  const groups: FileGroup[] = [
    {
      id: FileClass.App,
      files: [
        { kind: ChangeKind.MODIFY, path: "src/a.ts" },
        { kind: ChangeKind.ADD, path: "src/b.ts" },
      ],
    },
    {
      id: FileClass.Test,
      files: [{ kind: ChangeKind.ADD, path: "t/a.spec.ts" }],
    },
  ];
  const all: Record<string, unknown> = {
    filterText: "",
    counts: { filtered: 3, total: 5, viewed: 1 },
    groups,
    viewed: new Map<string, string>(),
    threadCounts: new Map<string, number>([["src/a.ts", 2]]),
    overviewAvailable: true,
    ...inputs,
  };
  for (const [name, value] of Object.entries(all)) {
    fixture.componentRef.setInput(name, value);
  }
  const filters: string[] = [];
  const files: string[] = [];
  let overviews = 0;
  fixture.componentInstance.filterChange.subscribe((v) => filters.push(v));
  fixture.componentInstance.fileSelect.subscribe((p) => files.push(p));
  fixture.componentInstance.overviewSelect.subscribe(() => overviews++);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  return { fixture, root, filters, files, overviews: () => overviews };
}

describe("FilesPaneComponent", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the counts, group titles with sizes and one row per file", () => {
    const h = setup();
    expect(h.root.querySelector(".files-counts")?.textContent).toContain(
      "3 of 5 files",
    );
    const titles = [...h.root.querySelectorAll(".group-title")].map((t) =>
      t.textContent?.replace(/\s+/g, " ").trim(),
    );
    expect(titles).toEqual(["Application code2", "Tests1"]);
    expect(h.root.querySelectorAll("app-changed-file-row")).toHaveLength(3);
  });

  it("shows the skipped note only when entries were skipped", () => {
    const h = setup();
    expect(h.root.querySelector(".files-skipped")).toBeNull();
    h.fixture.componentRef.setInput("skippedFiles", 2);
    h.fixture.detectChanges();
    expect(h.root.querySelector(".files-skipped")?.textContent).toContain(
      "2 changes could not be listed",
    );
    h.fixture.componentRef.setInput("skippedFiles", 1);
    h.fixture.detectChanges();
    expect(h.root.querySelector(".files-skipped")?.textContent).toContain(
      "1 change could not be listed",
    );
  });

  it("emits the typed filter text", () => {
    const h = setup();
    const input = h.root.querySelector<HTMLInputElement>(".files-filter");
    if (input === null) throw new Error("no filter input");
    input.value = "-spec";
    input.dispatchEvent(new Event("input"));
    expect(h.filters).toEqual(["-spec"]);
  });

  it("emits the path of a clicked file and marks the selected row", () => {
    const h = setup({ selectedPath: "src/b.ts" });
    const rows = h.root.querySelectorAll<HTMLElement>("app-changed-file-row");
    expect(rows[1]?.getAttribute("aria-selected")).toBe("true");
    expect(rows[0]?.getAttribute("aria-selected")).toBe("false");
    rows[2]?.click();
    expect(h.files).toEqual(["t/a.spec.ts"]);
  });

  it("offers the Overview entry only when available and emits on click", () => {
    const h = setup({ overviewSelected: true });
    const overview = h.root.querySelector<HTMLButtonElement>(".overview-row");
    expect(overview?.getAttribute("aria-selected")).toBe("true");
    overview?.click();
    expect(h.overviews()).toBe(1);
    h.fixture.componentRef.setInput("overviewAvailable", false);
    h.fixture.detectChanges();
    expect(h.root.querySelector(".overview-row")).toBeNull();
  });
});

describe("FilesPaneComponent file names", () => {
  it("shows the folder only on rows whose file name is listed twice", () => {
    const h = setup({
      groups: [
        {
          id: FileClass.App,
          files: [
            { kind: ChangeKind.MODIFY, path: "src/a.ts" },
            { kind: ChangeKind.MODIFY, path: "lib/a.ts" },
            { kind: ChangeKind.MODIFY, path: "src/b.ts" },
          ],
        },
      ],
    });
    const dirs = [...h.root.querySelectorAll("app-changed-file-row")].map(
      (r) => r.querySelector(".dir")?.textContent?.trim() ?? "",
    );
    expect(dirs).toEqual(["src/", "lib/", ""]);
  });

  it("swaps the counts and list for a skeleton while loading, and back after", () => {
    const h = setup({ loading: true });
    expect(h.root.querySelector(".files-skeleton")).not.toBeNull();
    expect(h.root.querySelector(".files-counts")).toBeNull();
    expect(h.root.querySelector(".files-filter")).not.toBeNull();
    h.fixture.componentRef.setInput("loading", false);
    h.fixture.detectChanges();
    expect(h.root.querySelector(".files-skeleton")).toBeNull();
    expect(h.root.querySelector(".files-counts")).not.toBeNull();
  });

  it.each([
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "⌘K"],
    ["Mozilla/5.0 (X11; Linux x86_64)", "Ctrl+K"],
  ])("shows the filter shortcut for %s as %s", (userAgent, tip) => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
    const h = setup();
    expect(h.root.querySelector(".filter-shortcut")?.textContent).toBe(tip);
    vi.restoreAllMocks();
  });
});
