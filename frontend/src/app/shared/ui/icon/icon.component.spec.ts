import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { IconComponent } from "./icon.component";
import { host } from "../../util/dom.testing";

@Component({
  imports: [IconComponent],
  template: `<button type="button"><svg appIcon name="check"></svg></button>`,
})
class ButtonHost {}

function svgElement(node: unknown): Element {
  if (!(node instanceof Element)) throw new Error("not an element");
  return node;
}

async function svgOf(inputs: Record<string, unknown>): Promise<Element> {
  const fixture = TestBed.createComponent(IconComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  return svgElement(fixture.nativeElement);
}

describe("IconComponent", () => {
  it("is an image with its label when a label is given", async () => {
    const svg = await svgOf({ name: "check", label: "Done" });
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toBe("Done");
    expect(svg.hasAttribute("aria-hidden")).toBe(false);
  });

  it("is hidden from assistive tech without a label", async () => {
    const svg = await svgOf({ name: "check" });
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.hasAttribute("role")).toBe(false);
    expect(svg.hasAttribute("aria-label")).toBe(false);
  });

  it("applies the size, 16 by default", async () => {
    expect((await svgOf({ name: "check" })).getAttribute("width")).toBe("16");
    const big = await svgOf({ name: "check", size: 40 });
    expect(big.getAttribute("width")).toBe("40");
    expect(big.getAttribute("height")).toBe("40");
  });

  it("renders the Lucide elements of the icon", async () => {
    const svg = await svgOf({ name: "circle-x" });
    expect(svg.querySelectorAll("circle").length).toBe(1);
    expect(svg.querySelectorAll("path").length).toBe(2);
    expect(svg.getAttribute("stroke")).toBe("currentColor");
  });

  it("is the svg itself, so buttons and rows align it with no wrapper element", async () => {
    const fixture = TestBed.createComponent(ButtonHost);
    await fixture.whenStable();
    const button = host(fixture).querySelector("button");
    const icon = button?.firstElementChild;
    expect(icon).toBeInstanceOf(SVGSVGElement);
    expect(icon?.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(icon?.querySelectorAll("path").length).toBeGreaterThan(0);
  });
});
