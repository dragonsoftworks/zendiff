import { TestBed } from "@angular/core/testing";
import { DiffSkeletonComponent } from "./diff-skeleton.component";

function render(split: boolean): HTMLElement {
  const fixture = TestBed.createComponent(DiffSkeletonComponent);
  fixture.componentRef.setInput("split", split);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe("DiffSkeletonComponent", () => {
  it("renders two columns in split mode", () => {
    expect(render(true).querySelectorAll(".column").length).toBe(2);
  });

  it("renders one column in unified mode", () => {
    expect(render(false).querySelectorAll(".column").length).toBe(1);
  });

  it("is busy and labelled", () => {
    const host = render(true);
    expect(host.getAttribute("aria-busy")).toBe("true");
    expect(host.getAttribute("aria-label")).toBe("Loading file");
  });

  it("draws the same bars every time", () => {
    const widths = (el: HTMLElement) =>
      Array.from(el.querySelectorAll<HTMLElement>(".dsw-bar")).map(
        (b) => b.style.width,
      );
    expect(widths(render(false))).toEqual(widths(render(false)));
  });
});
