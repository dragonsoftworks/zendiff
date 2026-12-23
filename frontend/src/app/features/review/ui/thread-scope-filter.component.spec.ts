import { TestBed } from "@angular/core/testing";
import {
  ThreadScope,
  ThreadStatus,
  scopeCounts,
} from "../data/review-ui.facade";
import { makeThread } from "../data/threads.testing";
import { createScopeFilter } from "./thread-scope-filter.testing";

describe("ThreadScopeFilterComponent", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it("shows counts including pending as active and marks aria-pressed", () => {
    const counts = scopeCounts([
      makeThread({ id: "open", status: ThreadStatus.OPEN }),
      makeThread({
        id: "pending-resolved",
        status: ThreadStatus.RESOLVED,
        pending: true,
      }),
      makeThread({ id: "done", status: ThreadStatus.RESOLVED }),
    ]);

    const h = createScopeFilter(ThreadScope.Active, counts);
    const buttons = h.buttons();

    expect(
      buttons.map((b) => b.textContent?.trim().replace(/\s+/g, " ")),
    ).toEqual(["Active(2)", "Resolved(1)", "All(3)"]);
    expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
      "false",
    ]);
  });

  it("emits the chosen scope when a toggle is clicked and updates aria-pressed", () => {
    const h = createScopeFilter(ThreadScope.Active, {
      active: 1,
      resolved: 2,
      all: 3,
    });

    h.buttons()[1]?.click();
    expect(h.changes).toEqual([ThreadScope.Resolved]);

    h.fixture.componentRef.setInput("scope", ThreadScope.Resolved);
    h.fixture.detectChanges();
    expect(h.buttons().map((b) => b.getAttribute("aria-pressed"))).toEqual([
      "false",
      "true",
      "false",
    ]);
  });
});
