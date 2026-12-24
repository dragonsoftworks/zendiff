// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-217-g6edcfa6a; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { AvatarComponent } from "./avatar.component";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [AvatarComponent],
  template: `<dsw-avatar [name]="name()" [label]="label()" />`,
})
class Host {
  readonly name = signal("Ada Lovelace");
  readonly label = signal("");
}

async function render() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  return {
    fixture,
    avatar: found(host(fixture), "dsw-avatar", HTMLElement),
  };
}

describe("dsw-avatar", () => {
  it.each([
    ["Ada Lovelace", "AL"],
    ["  grace brewster hopper ", "GH"],
    ["plato", "P"],
    ["\u00e9mile zola", "\u00c9Z"],
    ["e\u0301mile", "\u00c9"],
    ["q\u0301 zed", "Q\u0301Z"],
    [
      "\u{1F469}\u200d\u{1F680} crew \u{1F1EC}\u{1F1F7}",
      "\u{1F469}\u200d\u{1F680}\u{1F1EC}\u{1F1F7}",
    ],
    ["\u{1d518}na \u{1F680}", "\u{1d518}\u{1F680}"],
    ["Jane Doe (Contoso)", "JC"],
    ["", ""],
  ])("draws the initials of %j", async (name, initials) => {
    const { fixture, avatar } = await render();
    fixture.componentInstance.name.set(name);
    await fixture.whenStable();
    expect(avatar.textContent.trim()).toBe(initials);
  });

  it("is decoration until it has a label", async () => {
    const { fixture, avatar } = await render();
    expect(avatar.getAttribute("aria-hidden")).toBe("true");
    expect(avatar.hasAttribute("role")).toBe(false);

    fixture.componentInstance.label.set("Ada Lovelace");
    await fixture.whenStable();
    expect(avatar.hasAttribute("aria-hidden")).toBe(false);
    expect(avatar.getAttribute("role")).toBe("img");
    expect(avatar.getAttribute("aria-label")).toBe("Ada Lovelace");
  });
});
