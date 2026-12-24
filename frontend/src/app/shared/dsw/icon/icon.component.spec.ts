// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-210-g957ce765; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { IconComponent, IconTextDirective } from "./icon.component";
import { DSW_KIT_ICONS, provideDswIcons } from "./icons";
import { host } from "../../util/dom.testing";

@Component({
  imports: [IconComponent],
  template: `<button type="button"><svg appIcon name="check"></svg></button>`,
})
class ButtonHost {}

@Component({
  imports: [IconComponent, IconTextDirective],
  template: `<p>
    <span dswIconText i18n="@@dsw.icon.text"
      ><svg appIcon name="check"></svg>Copy</span
    >
  </p>`,
})
class IconTextHost {}

async function svgOf(inputs: Record<string, unknown>): Promise<Element> {
  const fixture = TestBed.createComponent(IconComponent);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  return host(fixture);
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

  it("maps size xs, sm, md and lg to their classes, with none by default", async () => {
    const sizes = ["xs", "sm", "md", "lg"];
    const plain = await svgOf({ name: "check" });
    for (const size of sizes) {
      expect(plain.classList).not.toContain(`dsw-icon-${size}`);
    }
    for (const size of sizes) {
      const svg = await svgOf({ name: "check", size });
      expect(svg.classList).toContain(`dsw-icon-${size}`);
    }
  });

  it("is a block flex-none square with no inline class", async () => {
    const svg = await svgOf({ name: "check" });
    expect(svg.classList).not.toContain("dsw-icon-inline");
    expect(svg.hasAttribute("stroke-width")).toBe(false);
    const style = getComputedStyle(svg);
    expect(style.display).toBe("block");
    expect(style.flexShrink).toBe("0");
  });

  it("wraps an icon and running text in dswIconText", async () => {
    const fixture = TestBed.createComponent(IconTextHost);
    await fixture.whenStable();
    const wrapper = host(fixture).querySelector("[dswIconText]");
    expect(wrapper?.classList).toContain("dsw-icon-text");
    expect(wrapper?.querySelector("svg[appIcon]")).not.toBeNull();
    expect(wrapper?.textContent).toContain("Copy");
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

  it("fills a logo and leaves the outline icons to the stroke", async () => {
    const logo = (await svgOf({ name: "brand-x" })).querySelector("path");
    expect(logo?.getAttribute("fill")).toBe("currentColor");
    expect(logo?.getAttribute("stroke")).toBe("none");
    const cross = (await svgOf({ name: "x" })).querySelector("path");
    expect(cross?.hasAttribute("fill")).toBe(false);
    expect(cross?.hasAttribute("transform")).toBe(false);
  });

  it("draws nothing for a name no set has", async () => {
    expect((await svgOf({ name: "no-such-icon" })).childElementCount).toBe(0);
  });

  it("is the svg itself, so buttons and rows align it with no wrapper element", async () => {
    const fixture = TestBed.createComponent(ButtonHost);
    await fixture.whenStable();
    const icon = host(fixture).querySelector("button")?.firstElementChild;
    expect(icon).toBeInstanceOf(SVGSVGElement);
    expect(icon?.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(icon?.querySelectorAll("path").length).toBeGreaterThan(0);
  });
});
