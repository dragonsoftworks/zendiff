// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { CardDirective } from "./card";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [CardDirective],
  template: `
    <section class="plain" dswCard></section>
    <div class="tight" dswCard padding="line"></div>
    <div class="roomy" dswCard filled padding="section"></div>
    <a class="link" dswCard href="#next"><span></span></a>
  `,
})
class Host {}

describe("dswCard", () => {
  async function classes(selector: string): Promise<DOMTokenList> {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root = host(fixture);
    return found(root, selector, Element).classList;
  }

  it("is a card with card padding and no fill by default", async () => {
    const list = await classes(".plain");
    expect(list.contains("dsw-card")).toBe(true);
    expect(list.contains("dsw-card-filled")).toBe(false);
    expect(list.contains("dsw-card-section")).toBe(false);
  });

  it("takes the fill and the section padding", async () => {
    const list = await classes(".roomy");
    expect(list.contains("dsw-card-filled")).toBe(true);
    expect(list.contains("dsw-card-section")).toBe(true);
  });

  it("takes the tight padding of a floating panel", async () => {
    const list = await classes(".tight");
    expect(list.contains("dsw-card-line")).toBe(true);
    expect(list.contains("dsw-card-section")).toBe(false);
  });

  it("works on a link", async () => {
    expect((await classes(".link")).contains("dsw-card")).toBe(true);
  });
});
