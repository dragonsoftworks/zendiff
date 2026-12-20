import { TestBed } from "@angular/core/testing";
import { ChangeKind } from "../data/file-content";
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
