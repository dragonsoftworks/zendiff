import { DiffMode } from "../../../shared/ui/diff-editor/diff-editor-view-zones";
import { ReviewDecision } from "../data/review.facade";
import { createPrHeader } from "./pr-header.testing";

describe("PrHeaderComponent actions", () => {
  it("hides review write controls when read-only and forwards decide, retry, and comment outputs", () => {
    const h = createPrHeader({
      canDecide: false,
      canComment: false,
    });

    expect(h.root.querySelector("app-decision-button")).toBeNull();
    expect(h.root.querySelector(".comment-btn")).toBeNull();

    h.setInputs({
      canDecide: true,
      canComment: true,
      decisionError: "Save failed",
    });

    h.root.querySelector<HTMLButtonElement>(".decision-main")?.click();
    expect(h.decisions).toEqual([ReviewDecision.APPROVE]);

    h.root.querySelector<HTMLButtonElement>(".retry-btn")?.click();
    expect(h.retries).toHaveLength(1);

    h.root.querySelector<HTMLButtonElement>(".comment-btn")?.click();
    expect(h.comments).toHaveLength(1);
  });

  it("toggles Unified and Split with aria-pressed and emits only on change", () => {
    const h = createPrHeader({ mode: DiffMode.Split });

    const [unifiedBtn, splitBtn] = h.modeButtons();
    expect(unifiedBtn?.getAttribute("aria-pressed")).toBe("false");
    expect(splitBtn?.getAttribute("aria-pressed")).toBe("true");

    splitBtn?.click();
    expect(h.modes).toEqual([]);

    unifiedBtn?.click();
    expect(h.modes).toEqual([DiffMode.Unified]);

    h.setInputs({ mode: DiffMode.Unified });
    expect(unifiedBtn?.getAttribute("aria-pressed")).toBe("true");
    expect(splitBtn?.getAttribute("aria-pressed")).toBe("false");
  });
});
