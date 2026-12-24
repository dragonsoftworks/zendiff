// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-217-g6edcfa6a; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FactsDirective } from "./facts";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [FactsDirective],
  template: `<dl dswFacts>
    <dt>{{ term }}</dt>
    <dd>{{ value }}</dd>
  </dl>`,
})
class Host {
  readonly term = "Branch";
  readonly value = "main";
}

describe("dswFacts", () => {
  it("styles a description list and keeps its pairs as children", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const list = found(host(fixture), "dl", HTMLElement);
    expect(list.classList.contains("dsw-facts")).toBe(true);
    expect(Array.from(list.children, (child) => child.tagName)).toEqual([
      "DT",
      "DD",
    ]);
  });
});
