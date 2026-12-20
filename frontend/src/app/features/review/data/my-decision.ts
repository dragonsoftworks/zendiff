import { ReviewDecision } from "../../../api";

/** Which icon marks the current user's own decision on an inbox row. */
export enum MyDecisionIcon {
  Approved = "approved",
  Waiting = "waiting",
  Rejected = "rejected",
  Commented = "commented",
}

/** The icon for the user's own decision; none for no decision or a reset one. */
export function myDecisionIcon(
  decision: ReviewDecision | undefined,
): MyDecisionIcon | undefined {
  switch (decision) {
    case undefined:
    case ReviewDecision.RESET:
      return undefined;
    case ReviewDecision.APPROVE:
    case ReviewDecision.APPROVE_WITH_SUGGESTIONS:
      return MyDecisionIcon.Approved;
    case ReviewDecision.WAIT:
      return MyDecisionIcon.Waiting;
    case ReviewDecision.REJECT:
      return MyDecisionIcon.Rejected;
    case ReviewDecision.COMMENT:
      return MyDecisionIcon.Commented;
    default: {
      const exhaustive: never = decision;
      // A value from a newer backend: no icon rather than a wrong one.
      void exhaustive;
      return undefined;
    }
  }
}
