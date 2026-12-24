import { TestBed } from "@angular/core/testing";
import { DiffSkeletonComponent } from "./diff-skeleton.component";
import { host } from "../../util/dom.testing";

function render(split: boolean): HTMLElement {
  const fixture = TestBed.createComponent(DiffSkeletonComponent);
  fixture.componentRef.setInput("split", split);
  fixture.detectChanges();
  return host(fixture);
}

describe("DiffSkeletonComponent", () => {
  it("renders two columns in split mode", () => {
    expect(render(true).querySelectorAll(".column").length).toBe(2);
  });

  it("renders one column in unified mode", () => {
    expect(render(false).querySelectorAll(".column").length).toBe(1);
  });

  it("is busy and labelled", () => {
    const skeleton = render(true);
    expect(skeleton.getAttribute("aria-busy")).toBe("true");
    expect(skeleton.getAttribute("aria-label")).toBe("Loading file");
  });

  it("draws the same bars every time", () => {
    expect(render(false).innerHTML).toBe(render(false).innerHTML);
  });
});
