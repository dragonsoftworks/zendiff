import { TestBed } from "@angular/core/testing";
import { ChangeKind } from "../data/file-content";
import { createFileHeaderBar } from "./file-header-bar.testing";

describe("FileHeaderBarComponent", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it("splits directory and file name and omits the badge for modifications", () => {
    const h = createFileHeaderBar({
      file: {
        kind: ChangeKind.MODIFY,
        path: "src/app/review/diff.component.ts",
      },
    });

    expect(h.dirText()).toBe("src/app/review/");
    expect(h.nameText()).toBe("diff.component.ts");
    expect(h.badgeText()).toBeNull();
    expect(h.statsText()).toEqual([]);
  });

  it("shows old -> new path and Renamed badge for renamed files", () => {
    const h = createFileHeaderBar({
      file: {
        kind: ChangeKind.RENAME,
        oldPath: "src/old/widget.ts",
        path: "src/new/widget.ts",
      },
    });

    expect(h.pathText()).toBe("src/old/widget.ts→src/new/widget.ts");
    expect(h.badgeText()).toBe("Renamed");
  });

  it("shows Added and Deleted badges for add and delete changes", () => {
    const added = createFileHeaderBar({
      file: { kind: ChangeKind.ADD, path: "README.md" },
    });
    expect(added.dirText()).toBe("");
    expect(added.nameText()).toBe("README.md");
    expect(added.badgeText()).toBe("Added");

    const deleted = createFileHeaderBar({
      file: { kind: ChangeKind.DELETE, path: "legacy/old.ts" },
    });
    expect(deleted.badgeText()).toBe("Deleted");
  });
});

describe("FileHeaderBarComponent controls", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it("formats line counts with the locale pipe including zero values", () => {
    const h = createFileHeaderBar({
      file: { kind: ChangeKind.MODIFY, path: "src/big.ts" },
      added: 1234,
      removed: 0,
    });

    expect(h.statsText()).toEqual(["+1,234", "-0"]);
  });

  it("emits viewedChange when the viewed checkbox toggles", () => {
    const h = createFileHeaderBar({
      file: { kind: ChangeKind.MODIFY, path: "src/a.ts" },
      viewed: false,
    });

    const input = h.viewedInput();
    expect(input?.checked).toBe(false);
    input?.click();
    h.fixture.detectChanges();
    expect(h.viewedChanges).toEqual([true]);

    h.fixture.componentRef.setInput("viewed", true);
    h.fixture.detectChanges();
    expect(h.viewedInput()?.checked).toBe(true);
  });

  it("emits previous and next with k/j hints and disables buttons at ends", () => {
    const h = createFileHeaderBar({
      file: { kind: ChangeKind.MODIFY, path: "src/a.ts" },
      canPrevious: true,
      canNext: true,
    });

    const [prevBtn, nextBtn] = h.navButtons();
    expect(prevBtn?.querySelector("kbd")?.textContent?.trim()).toBe("k");
    expect(nextBtn?.querySelector("kbd")?.textContent?.trim()).toBe("j");
    expect(prevBtn?.disabled).toBe(false);
    expect(nextBtn?.disabled).toBe(false);

    prevBtn?.click();
    nextBtn?.click();
    expect(h.previousCount()).toBe(1);
    expect(h.nextCount()).toBe(1);

    h.fixture.componentRef.setInput("canPrevious", false);
    h.fixture.componentRef.setInput("canNext", false);
    h.fixture.detectChanges();
    expect(prevBtn?.disabled).toBe(true);
    expect(nextBtn?.disabled).toBe(true);
  });
});
