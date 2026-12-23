// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Layout, WindowClass } from "../../../core/layout/window-class";
import { DSW_LAYOUT } from "./layout";

@Component({
  imports: [DSW_LAYOUT],
  template: `
    <div class="stack" dswStack></div>
    <div class="stack-5" dswStack gap="5"></div>
    <div class="cluster" dswCluster></div>
    <div class="cluster-row" dswCluster gap="2" justify="between"></div>
    <div class="cluster-center" dswCluster justify="center"></div>
    <div class="cluster-end" dswCluster justify="end"></div>
    <div class="split" dswSplit>
      <div class="start"></div>
      <div class="end"></div>
    </div>
    <div class="split-large" dswSplit stackBelow="large" gap="4">
      <div class="start"></div>
      <div class="end"></div>
    </div>
    <div class="center" dswCenter></div>
    <div class="center-narrow" dswCenter maxWidth="--dsw-reading-width"></div>
  `,
})
class Host {}

async function render(windowClass = signal<WindowClass>(WindowClass.Compact)) {
  TestBed.configureTestingModule({
    providers: [{ provide: Layout, useValue: { windowClass } }],
  });
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el: unknown = fixture.nativeElement;
  if (!(el instanceof HTMLElement)) throw new Error("no element");
  const find = (selector: string): HTMLElement => {
    const node = el.querySelector(selector);
    if (!(node instanceof HTMLElement)) throw new Error(`no ${selector}`);
    return node;
  };
  const css = (selector: string, property: string): string =>
    find(selector).style.getPropertyValue(property);
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
  };
  return { windowClass, find, css, settle };
}

describe("Layout primitives", () => {
  it("sets the stack class and gap property from the space step input", async () => {
    const { find, css } = await render();
    expect(find(".stack").classList).toContain("dsw-stack");
    expect(css(".stack", "--dsw-stack-gap")).toBe("var(--dsw-space-3)");
    expect(css(".stack-5", "--dsw-stack-gap")).toBe("var(--dsw-space-5)");
  });

  it("puts the cluster row class, gap property and justify class on each input", async () => {
    const { find, css } = await render();
    expect(find(".cluster").classList).toContain("dsw-cluster");
    expect(find(".cluster").classList).toContain("dsw-cluster-justify-start");
    expect(css(".cluster", "--dsw-cluster-gap")).toBe("var(--dsw-space-3)");
    expect(css(".cluster-row", "--dsw-cluster-gap")).toBe("var(--dsw-space-2)");
    expect(find(".cluster-row").classList).toContain(
      "dsw-cluster-justify-between",
    );
    expect(find(".cluster-center").classList).toContain(
      "dsw-cluster-justify-center",
    );
    expect(find(".cluster-end").classList).toContain("dsw-cluster-justify-end");
  });

  it("stacks a split below its window class and switches when the window class changes", async () => {
    const { windowClass, find, css, settle } = await render();
    expect(find(".split").classList).toContain("dsw-split");
    expect(css(".split", "--dsw-split-gap")).toBe("var(--dsw-space-3)");
    expect(find(".split").classList).toContain("dsw-split-stacked");
    expect(find(".split-large").classList).toContain("dsw-split-stacked");
    expect(css(".split-large", "--dsw-split-gap")).toBe("var(--dsw-space-4)");

    windowClass.set(WindowClass.Medium);
    await settle();
    expect(find(".split").classList).not.toContain("dsw-split-stacked");
    expect(find(".split-large").classList).toContain("dsw-split-stacked");

    windowClass.set(WindowClass.Expanded);
    await settle();
    expect(find(".split").classList).not.toContain("dsw-split-stacked");
    expect(find(".split-large").classList).toContain("dsw-split-stacked");

    windowClass.set(WindowClass.Large);
    await settle();
    expect(find(".split").classList).not.toContain("dsw-split-stacked");
    expect(find(".split-large").classList).not.toContain("dsw-split-stacked");
  });

  it("widens a centre column from medium and sets its max-width token", async () => {
    const { windowClass, find, css, settle } = await render();
    expect(find(".center").classList).toContain("dsw-center");
    expect(find(".center").classList).not.toContain("dsw-center-wide");
    expect(css(".center", "--dsw-center-max-width")).toBe(
      "var(--dsw-page-width)",
    );
    expect(css(".center-narrow", "--dsw-center-max-width")).toBe(
      "var(--dsw-reading-width)",
    );

    windowClass.set(WindowClass.Medium);
    await settle();
    expect(find(".center").classList).toContain("dsw-center-wide");
    expect(find(".center-narrow").classList).toContain("dsw-center-wide");

    windowClass.set(WindowClass.Compact);
    await settle();
    expect(find(".center").classList).not.toContain("dsw-center-wide");
  });
});
