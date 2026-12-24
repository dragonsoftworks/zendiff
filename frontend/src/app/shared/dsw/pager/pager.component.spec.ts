// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Directionality } from "@angular/cdk/bidi";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { PagerComponent } from "./pager.component";
import { found, host } from "../../util/dom.testing";

const ICON_CHEVRON_LEFT = "m15 18-6-6 6-6";
const ICON_CHEVRON_RIGHT = "m9 18 6-6-6-6";

async function render(inputs: Record<string, unknown>) {
  const fixture = TestBed.createComponent(PagerComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  const el = host(fixture);
  const button = (cls: string): HTMLButtonElement => {
    return found(el, `button.${cls}`, HTMLButtonElement);
  };
  const key = async (name: string): Promise<void> => {
    el.querySelector("nav")?.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true }),
    );
    await fixture.whenStable();
  };
  return { fixture, el, button, key };
}

describe("PagerComponent", () => {
  it("shows n of m between a previous and a next button", async () => {
    const { el, button } = await render({ page: 2, total: 5, label: "Pages" });
    expect(el.querySelector(".position")?.textContent).toContain("2 of 5");
    expect(el.querySelector("nav")?.getAttribute("aria-label")).toBe("Pages");
    expect(button("previous").getAttribute("aria-label")).toBe("Previous page");
    expect(button("next").getAttribute("aria-label")).toBe("Next page");
    expect(button("previous").getAttribute("aria-disabled")).toBeNull();
    expect(button("next").getAttribute("aria-disabled")).toBeNull();
  });

  it("the buttons step the page", async () => {
    const { fixture, el, button } = await render({ page: 2, total: 5 });
    button("next").click();
    await fixture.whenStable();
    expect(fixture.componentInstance.page()).toBe(3);
    button("previous").click();
    button("previous").click();
    await fixture.whenStable();
    expect(fixture.componentInstance.page()).toBe(1);
    expect(el.querySelector(".position")?.textContent).toContain("1 of 5");
  });

  it("first page: previous is aria-disabled and does nothing", async () => {
    const { fixture, button } = await render({ page: 1, total: 3 });
    expect(button("previous").getAttribute("aria-disabled")).toBe("true");
    expect(button("next").getAttribute("aria-disabled")).toBeNull();
    button("previous").click();
    await fixture.whenStable();
    expect(fixture.componentInstance.page()).toBe(1);
  });

  it("last page: next is aria-disabled and does nothing", async () => {
    const { fixture, button } = await render({ page: 3, total: 3 });
    expect(button("next").getAttribute("aria-disabled")).toBe("true");
    button("next").click();
    await fixture.whenStable();
    expect(fixture.componentInstance.page()).toBe(3);
  });

  it("ArrowRight and ArrowLeft step, and stop at the ends", async () => {
    const { fixture, key } = await render({ page: 2, total: 3 });
    await key("ArrowRight");
    expect(fixture.componentInstance.page()).toBe(3);
    await key("ArrowRight");
    expect(fixture.componentInstance.page()).toBe(3);
    await key("ArrowLeft");
    await key("ArrowLeft");
    await key("ArrowLeft");
    expect(fixture.componentInstance.page()).toBe(1);
  });

  it("renders nothing for one page or none", async () => {
    expect(
      (await render({ page: 1, total: 1 })).el.querySelector("nav"),
    ).toBeNull();
    expect(
      (await render({ page: 1, total: 0 })).el.querySelector("nav"),
    ).toBeNull();
  });

  it("keeps an out-of-range page inside 1..total in the display", async () => {
    const { el } = await render({ page: 9, total: 3 });
    expect(el.querySelector(".position")?.textContent).toContain("3 of 3");
  });
});

describe("PagerComponent without pages", () => {
  it("takes no room, so a stack draws no gap for it", async () => {
    const { fixture, el } = await render({ page: 1, total: 1 });
    expect(getComputedStyle(el).display).toBe("none");
    fixture.componentRef.setInput("total", 2);
    await fixture.whenStable();
    expect(getComputedStyle(el).display).toBe("inline-block");
  });
});

describe("PagerComponent right to left", () => {
  it("points and steps the way the text runs", async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: Directionality,
          useValue: { value: "rtl", valueSignal: signal("rtl") },
        },
      ],
    });
    const { fixture, button, key } = await render({ page: 2, total: 5 });
    const path = (cls: string): string | null | undefined =>
      button(cls).querySelector("path")?.getAttribute("d");
    expect(path("previous")).toBe(ICON_CHEVRON_RIGHT);
    expect(path("next")).toBe(ICON_CHEVRON_LEFT);
    await key("ArrowLeft");
    expect(fixture.componentInstance.page()).toBe(3);
    await key("ArrowRight");
    await key("ArrowRight");
    expect(fixture.componentInstance.page()).toBe(1);
  });
});
