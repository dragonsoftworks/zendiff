import { DiffMode } from "../../../shared/ui/diff-editor/diff-editor-view-zones";
import { ReviewDecision } from "../data/review.facade";
import { createPrHeader, makePrDetail } from "./pr-header.testing";

describe("PrHeaderComponent display", () => {
  it("shows PR identity, branches, draft badge only when draft, and a plain external anchor", () => {
    const h = createPrHeader({
      pullRequest: makePrDetail({ draft: true }),
    });

    expect(h.root.querySelector(".pr-id")?.textContent?.trim()).toBe("PR #42");
    expect(h.root.querySelector(".title")?.textContent?.trim()).toBe(
      "Refactor diff header",
    );
    expect(h.root.querySelector(".author-repo")?.textContent?.trim()).toBe(
      "by Alice Smith (zendiff)",
    );
    expect(h.root.querySelector(".branches")?.textContent?.trim()).toBe(
      "main ← feat/header",
    );
    expect(h.root.querySelector(".badge.draft")?.textContent?.trim()).toBe(
      "Draft",
    );

    const anchor = h.root.querySelector<HTMLAnchorElement>("a.open-link");
    expect(anchor?.getAttribute("href")).toBe(
      "https://dev.azure.com/org/proj/_git/zendiff/pullrequest/42",
    );
    expect(anchor?.getAttribute("target")).toBeNull();

    h.setInputs({
      pullRequest: makePrDetail({
        draft: false,
        url: "javascript:alert(1)",
      }),
    });
    expect(h.root.querySelector(".badge.draft")).toBeNull();
    expect(h.root.querySelector("a.open-link")).toBeNull();
  });
});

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
