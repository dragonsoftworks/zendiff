// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { TestBed } from "@angular/core/testing";
import { RowSkeletonComponent } from "./row-skeleton.component";

function elementOf(node: unknown): HTMLElement {
  if (!(node instanceof HTMLElement)) throw new Error("no element");
  return node;
}

async function render(inputs: Record<string, unknown>): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(RowSkeletonComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  return elementOf(fixture.nativeElement);
}

describe("RowSkeletonComponent", () => {
  it("draws three rows of a title and a meta bar by default", async () => {
    const rows = (await render({})).querySelectorAll(".row");
    expect(rows.length).toBe(3);
    expect(rows[0]?.querySelectorAll(".dsw-bar").length).toBe(2);
  });

  it("takes the count, the row height and the bar widths", async () => {
    const el = await render({
      count: 2,
      rowHeight: 60,
      titleWidth: 70,
      metaWidth: 20,
    });
    const rows = el.querySelectorAll<HTMLElement>(".row");
    expect(rows.length).toBe(2);
    expect(rows[0]?.style.height).toBe("60px");
    const bars = rows[0]?.querySelectorAll<HTMLElement>(".dsw-bar");
    expect(bars?.[0]?.style.width).toBe("70%");
    expect(bars?.[1]?.style.width).toBe("20%");
  });

  it("hides its bars from assistive technology instead of claiming to be busy", async () => {
    const box = (await render({})).querySelector(".dsw-skeleton");
    expect(box?.getAttribute("aria-hidden")).toBe("true");
    expect(box?.hasAttribute("aria-busy")).toBe(false);
  });
});
