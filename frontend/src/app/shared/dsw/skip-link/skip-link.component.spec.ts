// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { SkipLinkComponent } from "./skip-link.component";
import { host } from "../../util/dom.testing";

@Component({
  imports: [SkipLinkComponent],
  template: `
    <dsw-skip-link target="content" />
    <main id="content"></main>
  `,
})
class Host {}

@Component({ imports: [SkipLinkComponent], template: `<dsw-skip-link />` })
class Alone {}

@Component({
  imports: [SkipLinkComponent],
  template: `<dsw-skip-link
    label="Skip to the article"
    i18n-label="@@test.skip-link.1"
    target="content"
  />`,
})
class Labelled {}

describe("SkipLinkComponent", () => {
  it("links to the target id and moves focus to it, making it focusable", async () => {
    const fixture = TestBed.createComponent(Host);
    document.body.append(host(fixture));
    await fixture.whenStable();
    const el = host(fixture);
    const link = el.querySelector("a");
    expect(link?.getAttribute("href")).toBe("#content");
    expect(link?.textContent).toContain("Skip to content");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    link?.dispatchEvent(click);
    const main = el.querySelector("main");
    expect(click.defaultPrevented).toBe(true);
    expect(main?.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(main);
    el.remove();
  });

  it("targets main by default and leaves the click alone when the region is missing", async () => {
    const fixture = TestBed.createComponent(Alone);
    await fixture.whenStable();
    const link = host(fixture).querySelector("a");
    expect(link?.getAttribute("href")).toBe("#main");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    link?.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
  });

  it("uses the label input instead of the default text", async () => {
    const fixture = TestBed.createComponent(Labelled);
    await fixture.whenStable();
    const link = host(fixture).querySelector("a");
    expect(link?.textContent?.trim()).toBe("Skip to the article");
  });

  it("makes a non-control target focusable with no role and no ring", async () => {
    const fixture = TestBed.createComponent(Host);
    document.body.append(host(fixture));
    await fixture.whenStable();
    const el = host(fixture);
    const link = el.querySelector("a");
    link?.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
    const main = el.querySelector("main");
    expect(main?.getAttribute("tabindex")).toBe("-1");
    expect(main?.hasAttribute("role")).toBe(false);
    expect(main?.classList.contains("dsw-skip-target")).toBe(true);
    expect(document.activeElement).toBe(main);
    el.remove();
  });
});
