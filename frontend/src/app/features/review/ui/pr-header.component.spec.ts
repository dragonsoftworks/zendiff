import { DiffMode } from "../../../shared/ui/diff-editor/diff-editor-view-zones";
import { ReviewDecision, reviewerLabel } from "../data/review.facade";
import type { Reviewer } from "../data/review.facade";
import recordedReview from "../../../../testing/recorded/reviewGet.json";
import { recorded } from "../../../../testing/recorded.testing";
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

function reviewer(
  id: string,
  displayName: string,
  decision: ReviewDecision,
  isRequired = false,
): Reviewer {
  const review = recorded<{ pullRequest: { reviewers: Reviewer[] } }>(
    recordedReview,
  );
  const [first] = review.pullRequest.reviewers;
  if (first === undefined) throw new Error("the recording has no reviewer");
  first.identity.id = id;
  first.identity.displayName = displayName;
  first.identity.isGroup = false;
  first.decision = decision;
  first.isRequired = isRequired;
  return first;
}

describe("PrHeaderComponent reviewers", () => {
  it("describes every vote and the required flag in the aria-label, ordered", () => {
    const h = createPrHeader({
      pullRequest: makePrDetail({
        reviewers: [
          reviewer("1", "Ann", ReviewDecision.APPROVE),
          reviewer("2", "Bob", ReviewDecision.REJECT, true),
          reviewer("3", "Cy", ReviewDecision.APPROVE_WITH_SUGGESTIONS),
          reviewer("4", "Di", ReviewDecision.WAIT),
          reviewer("5", "Ed", ReviewDecision.RESET),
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
          reviewer("1", "[Harbor]\\Platform Team", ReviewDecision.RESET, true),
          reviewer("2", "Ann", ReviewDecision.APPROVE),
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
