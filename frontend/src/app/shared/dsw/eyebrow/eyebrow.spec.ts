// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-23-g1c591ae1; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { EyebrowDirective } from "./eyebrow";
import { host } from "../../util/dom.testing";

@Component({
  imports: [EyebrowDirective],
  template: `
    <h2 i18n="@@test.eyebrow.1" class="heading" dswEyebrow>Members</h2>
    <div i18n="@@test.eyebrow.2" class="plain" dswEyebrow>Settings</div>
  `,
})
class Host {}

describe("dswEyebrow", () => {
  it("styles a heading and a div", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = host(fixture);
    for (const selector of [".heading", ".plain"]) {
      expect(
        el.querySelector(selector)?.classList.contains("dsw-eyebrow"),
      ).toBe(true);
    }
  });

  it("sets no role on either element", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = host(fixture);
    for (const selector of [".heading", ".plain"]) {
      expect(el.querySelector(selector)?.hasAttribute("role")).toBe(false);
    }
  });
});
