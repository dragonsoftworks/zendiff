import { ReviewDecision } from "../data/review.facade";
import {
  ADO_DECISION_OPTIONS,
  createDecisionButton,
} from "./decision-button.testing";

describe("DecisionButtonComponent selection", () => {
  it("emits Approve from the main button when undecided and disables Reset in menu", () => {
    const h = createDecisionButton({ decisionOptions: ADO_DECISION_OPTIONS });

    const main = h.mainButton();
    expect(main?.textContent?.trim()).toBe("Approve");
    main?.click();
    expect(h.decisions).toEqual([ReviewDecision.APPROVE]);

    h.openMenu();
    const items = h.menuItems();
    expect(items.map((el) => el.getAttribute("data-decision"))).toEqual([
      ReviewDecision.APPROVE,
      ReviewDecision.APPROVE_WITH_SUGGESTIONS,
      ReviewDecision.WAIT,
      ReviewDecision.REJECT,
      ReviewDecision.RESET,
    ]);
    expect(items.some((el) => el.textContent?.includes("Comment"))).toBe(false);
    const resetItem = items.find(
      (el) => el.getAttribute("data-decision") === ReviewDecision.RESET,
    );
    expect(resetItem?.getAttribute("aria-disabled")).toBe("true");
  });

  it("shows the current decision with tone, emits Reset on main click, and marks it in the menu", () => {
    const h = createDecisionButton({
      decision: ReviewDecision.APPROVE,
      decisionOptions: ADO_DECISION_OPTIONS,
    });

    const main = h.mainButton();
    expect(main?.textContent?.trim()).toBe("Approved");
    expect(main?.classList.contains("dsw-button-success")).toBe(true);
    main?.click();
    expect(h.decisions).toEqual([ReviewDecision.RESET]);

    h.openMenu();
    const current = h
      .menuItems()
      .find(
        (el) => el.getAttribute("data-decision") === ReviewDecision.APPROVE,
      );
    expect(current?.getAttribute("aria-current")).toBe("true");
    current?.click();
    expect(h.decisions).toEqual([ReviewDecision.RESET]);

    h.openMenu();
    const waitItem = h
      .menuItems()
      .find((el) => el.getAttribute("data-decision") === ReviewDecision.WAIT);
    waitItem?.click();
    expect(h.decisions).toEqual([ReviewDecision.RESET, ReviewDecision.WAIT]);
  });
});

describe("DecisionButtonComponent states", () => {
  it("shows Wait and Reject tones and falls back to Approve when Reset is not supported", () => {
    const h = createDecisionButton({
      decision: ReviewDecision.WAIT,
      decisionOptions: [ReviewDecision.APPROVE, ReviewDecision.WAIT],
    });

    expect(h.mainButton()?.textContent?.trim()).toBe("Waiting for author");
    expect(h.mainButton()?.classList.contains("dsw-button-warning")).toBe(true);
    h.mainButton()?.click();
    expect(h.decisions).toEqual([ReviewDecision.APPROVE]);

    h.setInputs({ decision: ReviewDecision.REJECT });
    expect(h.mainButton()?.textContent?.trim()).toBe("Rejected");
    expect(h.mainButton()?.classList.contains("dsw-button-tone-danger")).toBe(
      true,
    );
  });

  it("disables actions and shows Sending… while pending", () => {
    const h = createDecisionButton({
      decision: ReviewDecision.APPROVE,
      pending: true,
    });

    expect(h.mainButton()?.getAttribute("aria-disabled")).toBe("true");
    expect(h.mainButton()?.getAttribute("aria-busy")).toBe("true");
    expect(h.toggleButton()?.getAttribute("aria-disabled")).toBe("true");
    expect(h.root.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      "Sending…",
    );
  });

  it("shows inline error with Retry when saving the decision fails", () => {
    const h = createDecisionButton({
      decision: undefined,
      error: "Could not save decision.",
    });

    const alert = h.root.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Could not save decision.");
    h.root.querySelector<HTMLButtonElement>(".retry-btn")?.click();
    expect(h.retries).toHaveLength(1);
  });

  it("hides the split button when decisionOptions is empty", () => {
    const h = createDecisionButton({ decisionOptions: [] });
    expect(h.mainButton()).toBeNull();
    expect(h.toggleButton()).toBeNull();
  });
});
