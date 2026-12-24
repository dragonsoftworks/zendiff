// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MediaDirective } from "./media";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [MediaDirective],
  template: `
    <div class="default" dswMedia></div>
    <div class="square" dswMedia ratio="1" size="--app-thumb-size"></div>
    <div class="standard" dswMedia ratio="4:3" [fit]="contain"></div>
  `,
})
class Host {
  protected readonly contain = "contain";
}

async function render() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const root = host(fixture);
  const find = (selector: string): HTMLElement =>
    found(root, selector, HTMLElement);
  return find;
}

describe("MediaDirective", () => {
  it("defaults to a 16:9 cover frame that fills its container", async () => {
    const el = (await render())(".default");
    expect(el.classList).toContain("dsw-media");
    expect(el.classList).not.toContain("dsw-media-contain");
    expect(el.style.getPropertyValue("--_media-ratio")).toBe("16 / 9");
    expect(el.style.getPropertyValue("--_media-size")).toBe("");
  });

  it("takes the ratio, the fit and a size token", async () => {
    const find = await render();
    expect(find(".square").style.getPropertyValue("--_media-ratio")).toBe("1");
    expect(find(".square").style.getPropertyValue("--_media-size")).toBe(
      "var(--app-thumb-size)",
    );
    expect(find(".standard").style.getPropertyValue("--_media-ratio")).toBe(
      "4 / 3",
    );
    expect(find(".standard").classList).toContain("dsw-media-contain");
  });
});
