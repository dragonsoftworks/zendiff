// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { TopBarComponent } from "./top-bar.component";
import { element, found } from "../../util/dom.testing";

@Component({
  imports: [TopBarComponent],
  template: `<dsw-top-bar [middleOnly]="searching()">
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
  readonly searching = signal(false);
}

async function render(): Promise<{
  el: HTMLElement;
  host: Host;
  stable: () => Promise<void>;
}> {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = element(fixture.nativeElement);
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
    expect(el.querySelector("dsw-top-bar")?.getAttribute("data-dsw-size")).toBe(
      "sm",
    );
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

  it("hides start and end while the middle has the bar", async () => {
    const { el, host, stable } = await render();
    document.body.append(el);
    const shown = (slot: string): boolean => {
      const node = found(el, slot, Element);
      return getComputedStyle(node).display !== "none";
    };
    expect([shown(".start"), shown(".end")]).toEqual([true, true]);
    host.searching.set(true);
    await stable();
    expect([shown(".start"), shown(".middle"), shown(".end")]).toEqual([
      false,
      true,
      false,
    ]);
    el.remove();
  });

  it("lets the start shrink and never the end", async () => {
    await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\s+/g, "");
    expect(css).toMatch(/\.start\[[^\]]+\]\{flex:0999auto/);
    expect(css).toMatch(/\.end\[[^\]]+\]\{flex:none/);
  });

  // fixed-bar-sizes: the bar's block size and the end slot's inline size come from the two kit knobs, so a signed-out bar keeps its size.
  it("fixed-bar-sizes: sizes the bar and the end slot from the kit knobs", async () => {
    await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\s+/g, "");
    expect(css).toContain("min-block-size:var(--dsw-top-bar-height)");
    expect(css).toContain("min-inline-size:var(--dsw-top-bar-slot)");
  });
});
