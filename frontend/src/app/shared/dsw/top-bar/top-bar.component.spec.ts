// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { TopBarComponent } from "./top-bar.component";

@Component({
  imports: [TopBarComponent],
  template: `<dsw-top-bar>
    <a class="account" dswTopBarEnd>{{ label }}</a>
    <strong class="brand" dswTopBarStart></strong>
    <span class="search"></span>
    @if (signedIn()) {
      <a class="settings" dswTopBarEnd>{{ label }}</a>
    }
  </dsw-top-bar>`,
})
class Host {
  readonly label = "x";
  readonly signedIn = signal(true);
}

async function render(): Promise<{
  el: HTMLElement;
  host: Host;
  stable: () => Promise<void>;
}> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el: unknown = fixture.nativeElement;
  if (!(el instanceof HTMLElement)) throw new Error("no element");
  return {
    el,
    host: fixture.componentInstance,
    stable: () => fixture.whenStable(),
  };
}

describe("TopBarComponent", () => {
  it("is one header landmark holding the start, middle and end slots in order", async () => {
    const { el } = await render();
    const headers = el.querySelectorAll("header");
    expect(headers.length).toBe(1);
    const slots = [...(headers[0]?.children ?? [])].map((c) => c.className);
    expect(slots).toEqual(["start", "middle", "end"]);
  });

  it("projects the brand into start, other content into middle, actions into end", async () => {
    const { el } = await render();
    expect(el.querySelector(".start .brand")).not.toBeNull();
    expect(el.querySelector(".middle .search")).not.toBeNull();
    expect(el.querySelector(".middle .brand, .middle .account")).toBeNull();
    expect(el.querySelector(".end .account")).not.toBeNull();
    expect(el.querySelector(".end .settings")).not.toBeNull();
  });

  it("keeps the start and middle slots when the end slot loses an action", async () => {
    const { el, host, stable } = await render();
    const start = el.querySelector(".start");
    const middle = el.querySelector(".middle");
    host.signedIn.set(false);
    await stable();
    expect(el.querySelector(".end .settings")).toBeNull();
    expect(el.querySelector(".end .account")).not.toBeNull();
    expect(el.querySelector(".start")).toBe(start);
    expect(el.querySelector(".middle")).toBe(middle);
  });
});
