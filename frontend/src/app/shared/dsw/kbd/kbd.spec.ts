// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-217-g6edcfa6a; rerun bin/preset.
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { KbdDirective } from "./kbd";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [KbdDirective],
  template: `<kbd dswKbd>{{ key }}</kbd>`,
})
class Host {
  readonly key = "Esc";
}

describe("dswKbd", () => {
  it("styles a kbd and keeps its text", async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const key = found(host(fixture), "kbd", HTMLElement);
    expect(key.classList.contains("dsw-kbd")).toBe(true);
    expect(key.textContent).toBe("Esc");
  });
});
