// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { TestBed } from "@angular/core/testing";
import { RowSkeletonComponent } from "./row-skeleton.component";
import { host } from "../../util/dom.testing";

async function render(inputs: Record<string, unknown>): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(RowSkeletonComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  return host(fixture);
}

describe("RowSkeletonComponent", () => {
  it("draws three rows of a title and a meta bar by default", async () => {
    const rows = (await render({})).querySelectorAll(".row");
    expect(rows.length).toBe(3);
    expect(rows[0]?.querySelectorAll(".dsw-bar").length).toBe(2);
  });

  it("takes the count and the bar widths", async () => {
    const el = await render({
      count: 2,
      titleWidth: 70,
      metaWidth: 20,
    });
    const rows = el.querySelectorAll<HTMLElement>(".row");
    expect(rows.length).toBe(2);
    const bars = rows[0]?.querySelectorAll<HTMLElement>(".dsw-bar");
    expect(bars?.[0]?.style.width).toBe("70%");
    expect(bars?.[1]?.style.width).toBe("20%");
  });

  it("is as high as the row it stands in for", async () => {
    const height = async (inputs: Record<string, unknown>) =>
      (await render(inputs)).querySelector<HTMLElement>(".row")?.style.height;
    expect(await height({})).toBe("var(--dsw-row-two-line)");
    expect(await height({ density: "dense" })).toBe("var(--dsw-row-dense)");
  });

  it("draws one bar for a row of one line", async () => {
    const el = await render({ count: 1, density: "row" });
    expect(el.querySelectorAll(".dsw-bar").length).toBe(1);
  });

  it("hides its bars from assistive technology instead of claiming to be busy", async () => {
    const box = (await render({})).querySelector(".dsw-skeleton");
    expect(box?.getAttribute("aria-hidden")).toBe("true");
    expect(box?.hasAttribute("aria-busy")).toBe(false);
  });
});
