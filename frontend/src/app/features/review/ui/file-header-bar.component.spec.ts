import { TestBed } from "@angular/core/testing";
import { ChangeKind } from "../data/review-ui.facade";
import { createFileHeaderBar } from "./file-header-bar.testing";

describe("FileHeaderBarComponent controls", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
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

  it("emits previous and next and disables buttons at ends", () => {
    const h = createFileHeaderBar({
      file: { kind: ChangeKind.MODIFY, path: "src/a.ts" },
      canPrevious: true,
      canNext: true,
    });

    const [prevBtn, nextBtn] = h.navButtons();
    expect(prevBtn?.querySelector("kbd")).toBeNull();
    expect(prevBtn?.getAttribute("aria-disabled")).toBeNull();
    expect(nextBtn?.getAttribute("aria-disabled")).toBeNull();

    prevBtn?.click();
    nextBtn?.click();
    expect(h.previousCount()).toBe(1);
    expect(h.nextCount()).toBe(1);

    h.fixture.componentRef.setInput("canPrevious", false);
    h.fixture.componentRef.setInput("canNext", false);
    h.fixture.detectChanges();
    expect(prevBtn?.getAttribute("aria-disabled")).toBe("true");
    expect(nextBtn?.getAttribute("aria-disabled")).toBe("true");
    prevBtn?.click();
    nextBtn?.click();
    expect(h.previousCount()).toBe(1);
    expect(h.nextCount()).toBe(1);
  });

  it("shows added and removed counts right of the path with one label", () => {
    const h = createFileHeaderBar({
      file: { kind: ChangeKind.MODIFY, path: "src/a.ts" },
      stats: { added: 18, removed: 7 },
    });
    expect(h.statsText()).toEqual(["+18", "−7"]);
    expect(h.statsLabel()).toBe("Lines added: 18, removed: 7");
  });

  it("hides the stats until counts arrive and again when they clear", () => {
    const h = createFileHeaderBar({
      file: { kind: ChangeKind.MODIFY, path: "src/a.ts" },
    });
    expect(h.statsText()).toEqual([]);
    h.fixture.componentRef.setInput("stats", { added: 1, removed: 0 });
    h.fixture.detectChanges();
    expect(h.statsText()).toEqual(["+1", "−0"]);
    h.fixture.componentRef.setInput("stats", undefined);
    h.fixture.detectChanges();
    expect(h.statsText()).toEqual([]);
  });
});

describe("FileHeaderBarComponent rename path", () => {
  it("shows git's rename form and keeps the badge", () => {
    TestBed.configureTestingModule({});
    const h = createFileHeaderBar({
      file: {
        kind: ChangeKind.RENAME,
        path: "/src/billing/Invoice.java",
        oldPath: "/src/invoicing/Invoice.java",
      },
    });
    expect(h.pathText().replace(/\s+/g, "")).toBe(
      "src/{invoicing→billing}/Invoice.java",
    );
    const root: HTMLElement = h.fixture.nativeElement;
    expect(root.querySelector("dsw-tag")?.textContent?.trim()).toBe("Renamed");
  });
});
