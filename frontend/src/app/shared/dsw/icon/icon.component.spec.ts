// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { IconComponent } from "./icon.component";
import { DSW_KIT_ICONS, provideDswIcons } from "./icons";

@Component({
  imports: [IconComponent],
  template: `<button type="button"><svg appIcon name="check"></svg></button>`,
})
class ButtonHost {}

@Component({
  imports: [IconComponent],
  template: `<p><svg appIcon name="check" inline></svg></p>`,
})
class InlineHost {}

function elementOf(node: unknown): Element {
  if (!(node instanceof Element)) throw new Error("the fixture has no element");
  return node;
}

async function svgOf(inputs: Record<string, unknown>): Promise<Element> {
  const fixture = TestBed.createComponent(IconComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  return elementOf(fixture.nativeElement);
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

  it("takes the md size token only when asked, sm by default", async () => {
    expect((await svgOf({ name: "check" })).classList).not.toContain(
      "dsw-icon-md",
    );
    expect((await svgOf({ name: "check", size: "md" })).classList).toContain(
      "dsw-icon-md",
    );
  });

  it("is a block flex-none icon by default, with no inline class", async () => {
    const svg = await svgOf({ name: "check" });
    expect(svg.classList).not.toContain("dsw-icon-inline");
    const style = getComputedStyle(svg);
    expect(style.display).toBe("block");
    expect(style.flexShrink).toBe("0");
  });

  it("takes the inline class and vertical-align from the input or attribute", async () => {
    const byInput = await svgOf({ name: "check", inline: true });
    expect(byInput.classList).toContain("dsw-icon-inline");
    const style = getComputedStyle(byInput);
    expect(style.display).toBe("inline-block");
    expect(style.verticalAlign).toBe("-2px"); // -0.125em at the 16px root
    const fixture = TestBed.createComponent(InlineHost);
    await fixture.whenStable();
    const marked = elementOf(fixture.nativeElement).querySelector("svg");
    expect(marked?.classList).toContain("dsw-icon-inline");
  });
});

describe("IconComponent icon sets", () => {
  it("renders the Lucide elements of the icon", async () => {
    const svg = await svgOf({ name: "circle-x" });
    expect(svg.querySelectorAll("circle").length).toBe(1);
    expect(svg.querySelectorAll("path").length).toBe(2);
    expect(svg.getAttribute("stroke")).toBe("currentColor");
  });

  it("draws every line of circle-alert with its coordinates", async () => {
    const lines = (await svgOf({ name: "circle-alert" })).querySelectorAll(
      "line",
    );
    expect(lines.length).toBe(2);
    for (const line of lines) {
      expect(line.getAttribute("y1")).not.toBeNull();
    }
  });

  it("has the icons of every app the kit came from", () => {
    for (const name of [
      "file-diff",
      "panel-left-open",
      "bold",
      "grip-vertical",
    ]) {
      expect(DSW_KIT_ICONS[name]?.length).toBeGreaterThan(0);
    }
  });

  it("draws an app icon given with provideDswIcons, and lets it replace a kit icon", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideDswIcons({ logo: [{ tag: "rect", attrs: { width: "4" } }] }),
        provideDswIcons({ check: [{ tag: "circle", attrs: { r: "1" } }] }),
      ],
    });
    const logo = await svgOf({ name: "logo" });
    expect(logo.querySelector("rect")?.getAttribute("width")).toBe("4");
    const check = await svgOf({ name: "check" });
    expect(check.querySelector("circle")?.getAttribute("r")).toBe("1");
    expect(check.querySelector("path")).toBeNull();
  });

  it("draws nothing for a name no set has", async () => {
    expect((await svgOf({ name: "no-such-icon" })).childElementCount).toBe(0);
  });

  it("is the svg itself, so buttons and rows align it with no wrapper element", async () => {
    const fixture = TestBed.createComponent(ButtonHost);
    await fixture.whenStable();
    const icon = elementOf(fixture.nativeElement).querySelector(
      "button",
    )?.firstElementChild;
    expect(icon).toBeInstanceOf(SVGSVGElement);
    expect(icon?.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(icon?.querySelectorAll("path").length).toBeGreaterThan(0);
  });
});
