import { DiffMode } from "../../../shared/ui/diff-editor/diff-editor-view-zones";
import { ReviewDecision } from "../data/review.facade";
import { reviewerLabel } from "../data/review-page.model";
import { createPrHeader, makePrDetail } from "./pr-header.testing";

describe("PrHeaderComponent actions", () => {
  it("hides review write controls when read-only and forwards decide and retry outputs", () => {
    const h = createPrHeader({
      canDecide: false,
    });

    expect(h.root.querySelector("app-decision-button")).toBeNull();

    h.setInputs({
      canDecide: true,
      decisionError: "Save failed",
    });

    h.root.querySelector<HTMLButtonElement>(".decision-main")?.click();
    expect(h.decisions).toEqual([ReviewDecision.APPROVE]);

    h.root.querySelector<HTMLButtonElement>(".retry-btn")?.click();
    expect(h.retries).toHaveLength(1);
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

const person = (id: string, displayName: string) => ({
  id,
  displayName,
  isGroup: false,
});

describe("PrHeaderComponent reviewers", () => {
  it("describes every vote and the required flag in the aria-label, ordered", () => {
    const h = createPrHeader({
      pullRequest: makePrDetail({
        reviewers: [
          { identity: person("1", "Ann"), decision: ReviewDecision.APPROVE },
          {
            identity: person("2", "Bob"),
            decision: ReviewDecision.REJECT,
            isRequired: true,
          },
          {
            identity: person("3", "Cy"),
            decision: ReviewDecision.APPROVE_WITH_SUGGESTIONS,
          },
          { identity: person("4", "Di"), decision: ReviewDecision.WAIT },
          { identity: person("5", "Ed"), decision: ReviewDecision.RESET },
        ],
      }),
    });

    const el = h.root.querySelector(".reviewers");
    expect(el?.tagName).toBe("UL");
    expect(el?.getAttribute("aria-label")).toBe(
      "Bob rejected (required); Di is waiting for the author; Cy approved with suggestions; Ann approved; Ed has not voted",
    );
    expect(h.root.querySelectorAll("li.reviewer")).toHaveLength(5);
    expect(h.root.querySelector(".reviewer")?.classList).toContain("required");
  });
});

describe("PrHeaderComponent reviewer chips", () => {
  it("gives each chip its own status label and no group tooltip", () => {
    const h = createPrHeader({
      pullRequest: makePrDetail({
        reviewers: [
          {
            identity: person("1", "[Harbor]\\Platform Team"),
            decision: ReviewDecision.RESET,
            isRequired: true,
          },
          { identity: person("2", "Ann"), decision: ReviewDecision.APPROVE },
        ],
      }),
    });

    const chips = h.root.querySelectorAll(".reviewer");
    expect(chips[0]?.getAttribute("aria-label")).toBe(
      "Platform Team: Not voted · required",
    );
    expect(chips[0]?.textContent).toContain("Platform Team");
    expect(chips[1]?.getAttribute("aria-label")).toBe("Ann: Approved");
    expect(chips[0]?.getAttribute("tabindex")).toBe("0");
    expect(h.root.querySelector(".reviewers")?.hasAttribute("mattooltip")).toBe(
      false,
    );
  });
});

describe("PrHeaderComponent without reviewers", () => {
  it("appends nothing without reviewers", () => {
    const h = createPrHeader();

    expect(h.root.querySelector(".reviewers")).toBeNull();
    expect(h.root.querySelectorAll(".line2 .sep")).toHaveLength(2);
  });
});

describe("PrHeaderComponent open link", () => {
  it("sends the pull request link to the system browser through openExternalUrl", () => {
    const h = createPrHeader();
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click");
    const link = h.root.querySelector<HTMLAnchorElement>("a.open-link");
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    link?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(anchorClick).toHaveBeenCalledTimes(1);
    anchorClick.mockRestore();
  });
});

describe("reviewerLabel", () => {
  it("strips a leading bracket scope only", () => {
    expect(reviewerLabel("[Harbor Platform]\\Platform Team")).toBe(
      "Platform Team",
    );
    expect(reviewerLabel("Sam Maintainer")).toBe("Sam Maintainer");
    expect(reviewerLabel("Team [x]\\y")).toBe("Team [x]\\y");
    expect(reviewerLabel("[Scope]\\")).toBe("[Scope]\\");
  });
});
