import { ReviewDecision } from "../../../api";
import { MyDecisionIcon, myDecisionIcon } from "./my-decision";

describe("myDecisionIcon", () => {
  it.each([
    [ReviewDecision.APPROVE, MyDecisionIcon.Approved],
    [ReviewDecision.APPROVE_WITH_SUGGESTIONS, MyDecisionIcon.Approved],
    [ReviewDecision.WAIT, MyDecisionIcon.Waiting],
    [ReviewDecision.REJECT, MyDecisionIcon.Rejected],
    [ReviewDecision.COMMENT, MyDecisionIcon.Commented],
  ])("maps %s to its icon", (decision, icon) => {
    expect(myDecisionIcon(decision)).toBe(icon);
  });

  it("shows no icon without a decision, after a reset, or for an unknown value", () => {
    expect(myDecisionIcon(undefined)).toBeUndefined();
    expect(myDecisionIcon(ReviewDecision.RESET)).toBeUndefined();
    expect(myDecisionIcon(JSON.parse('"MYSTERY"'))).toBeUndefined();
  });
});
