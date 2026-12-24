// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { NavItemDirective } from "./nav-item";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [NavItemDirective],
  template: `
    <a class="top" dswNavItem href="#a"><span></span></a>
    <a class="nested" dswNavItem sub href="#b"><span></span></a>
    <button class="action" type="button" dswNavItem><span></span></button>
  `,
})
class Host {}

describe("dswNavItem", () => {
  async function classes(selector: string): Promise<DOMTokenList> {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root = host(fixture);
    return found(root, selector, Element).classList;
  }

  it("is a row on a link and on a button", async () => {
    expect((await classes(".top")).contains("dsw-nav-item")).toBe(true);
    expect((await classes(".action")).contains("dsw-nav-item")).toBe(true);
  });

  it("indents only with sub", async () => {
    expect((await classes(".top")).contains("dsw-nav-item-sub")).toBe(false);
    expect((await classes(".nested")).contains("dsw-nav-item-sub")).toBe(true);
  });
});
