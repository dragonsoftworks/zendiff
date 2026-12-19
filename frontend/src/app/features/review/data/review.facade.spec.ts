import { TestBed } from "@angular/core/testing";
import {
  PULL_REQUEST_SOURCE,
  QuickFilter,
  ReviewFacade,
} from "./review.facade";
import type { PullRequest } from "./review.facade";

function pr(id: number, mine: boolean, title = `Change ${id}`): PullRequest {
  return {
    id,
    title,
    draft: false,
    repo: "web",
    author: "Ann",
    target: "main",
    source: `fix/${id}`,
    comments: 0,
    updatedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    mine,
    url: `https://example.test/${id}`,
  };
}

function facade(): ReviewFacade {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: PULL_REQUEST_SOURCE,
        useValue: () => [
          pr(30, true),
          pr(20, false),
          pr(10, true, "Add cache"),
        ],
      },
    ],
  });
  return TestBed.inject(ReviewFacade);
}

describe("ReviewFacade", () => {
  it("lists all pull requests with their age and counts the own ones", () => {
    const f = facade();
    expect(f.rows().map((r) => r.id)).toEqual([30, 20, 10]);
    expect(f.rows()[0]?.age).toBe("5m ago");
    expect(f.allCount()).toBe(3);
    expect(f.mineCount()).toBe(2);
  });

  it("narrows the list by the quick filter and the text", () => {
    const f = facade();
    f.setQuick(QuickFilter.Mine);
    expect(f.rows().map((r) => r.id)).toEqual([30, 10]);
    f.setText("cache");
    expect(f.rows().map((r) => r.id)).toEqual([10]);
    expect(f.allCount()).toBe(1);
  });

  it("moves the selection inside the list", () => {
    const f = facade();
    f.move(1);
    expect(f.selected()?.id).toBe(20);
    expect(f.selectedIndex()).toBe(1);
    f.move(-5);
    expect(f.selectedId()).toBe(30);
    f.move(9);
    expect(f.selectedId()).toBe(10);
  });

  it("selects the first row on load and when the selection drops out", () => {
    const f = facade();
    expect(f.selectedId()).toBe(30);
    f.select(20);
    expect(f.selectedId()).toBe(20);
    f.setText("cache");
    expect(f.selectedId()).toBe(10);
    f.setText("");
    expect(f.selectedId()).toBe(20);
    f.setQuick(QuickFilter.Mine);
    expect(f.selectedId()).toBe(30);
    f.setText("zzzz");
    expect(f.selectedId()).toBeUndefined();
  });
});
