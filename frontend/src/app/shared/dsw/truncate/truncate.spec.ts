// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { TruncateDirective, type DswTruncateLines } from "./truncate";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [TruncateDirective],
  template: `
    <span class="one" dswTruncate></span>
    <p class="two" dswTruncate lines="2"></p>
    <p class="bound" dswTruncate [lines]="lines()"></p>
  `,
})
class Host {
  readonly lines = signal<`${DswTruncateLines}`>("1");
}

async function render() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const root = host(fixture);
  const find = (selector: string): HTMLElement =>
    found(root, selector, HTMLElement);
  return { fixture, find };
}

describe("dswTruncate", () => {
  it("cuts on one line by default, with no clamp", async () => {
    const { find } = await render();
    expect(find(".one").classList).toContain("dsw-truncate");
    expect(find(".one").classList).not.toContain("dsw-truncate-clamp");
    expect(find(".one").style.getPropertyValue("--_truncate-lines")).toBe("1");
  });

  it("clamps at two lines", async () => {
    const { find } = await render();
    expect(find(".two").classList).toContain("dsw-truncate-clamp");
    expect(find(".two").style.getPropertyValue("--_truncate-lines")).toBe("2");
  });

  it("follows a bound value", async () => {
    const { fixture, find } = await render();
    expect(find(".bound").classList).not.toContain("dsw-truncate-clamp");
    fixture.componentInstance.lines.set("2");
    await fixture.whenStable();
    expect(find(".bound").classList).toContain("dsw-truncate-clamp");
  });
});
