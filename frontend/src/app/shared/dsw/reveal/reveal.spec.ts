// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DSW_REVEAL } from "./reveal";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [DSW_REVEAL],
  template: `
    <div class="fade" dswReveal [shown]="shown()">
      <button type="button" [attr.aria-label]="label"></button>
    </div>
  `,
})
class Host {
  readonly shown = signal(false);
  readonly label = "x";
}

async function render() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = host(fixture);
  const find = (selector: string): HTMLElement =>
    found(el, selector, HTMLElement);
  const show = async (value: boolean): Promise<void> => {
    fixture.componentInstance.shown.set(value);
    await fixture.whenStable();
  };
  return { find, show };
}

describe("DswReveal", () => {
  it("is inert and not marked shown while hidden", async () => {
    const { find } = await render();
    const fade = find(".fade");
    expect(fade.classList.contains("dsw-reveal")).toBe(true);
    expect(fade.classList.contains("dsw-reveal-shown")).toBe(false);
    expect(fade.hasAttribute("inert")).toBe(true);
  });

  it("drops inert and gets the shown class when shown, and goes back when hidden again", async () => {
    const { find, show } = await render();
    await show(true);
    expect(find(".fade").hasAttribute("inert")).toBe(false);
    expect(find(".fade").classList.contains("dsw-reveal-shown")).toBe(true);
    await show(false);
    expect(find(".fade").hasAttribute("inert")).toBe(true);
    expect(find(".fade").classList.contains("dsw-reveal-shown")).toBe(false);
  });
});
