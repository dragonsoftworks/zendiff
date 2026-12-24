// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { BareListDirective } from "./bare-list";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [BareListDirective],
  template: `
    <ul class="unordered" dswBareList>
      <li></li>
    </ul>
    <ol class="ordered" dswBareList>
      <li></li>
    </ol>
  `,
})
class Host {}

async function render() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const root = host(fixture);
  return (selector: string): HTMLElement => found(root, selector, HTMLElement);
}

describe("dswBareList", () => {
  it("styles a ul and keeps its list role", async () => {
    const find = await render();
    expect(find(".unordered").classList).toContain("dsw-bare-list");
    expect(find(".unordered").getAttribute("role")).toBe("list");
  });

  it("styles an ol and keeps its list role", async () => {
    const find = await render();
    expect(find(".ordered").classList).toContain("dsw-bare-list");
    expect(find(".ordered").getAttribute("role")).toBe("list");
  });
});
