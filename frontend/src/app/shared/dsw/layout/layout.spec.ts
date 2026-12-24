// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-89-g5a832ac0; rerun bin/preset.
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Layout, WindowClass } from "../../../core/layout/window-class";
import { DSW_LAYOUT, WINDOW_CLASS_RANK } from "./layout";
import { found, host } from "../../util/dom.testing";

@Component({
  imports: [DSW_LAYOUT],
  template: `
    <div class="stack" dswStack></div>
    <div class="stack-section" dswStack gap="section"></div>
    <div class="stack-card" dswStack gap="card"></div>
    <div class="stack-start" dswStack align="start"></div>
    <div class="cluster" dswCluster></div>
    <div
      class="cluster-row"
      dswCluster
      gap="none"
      justify="between"
      align="baseline"
    ></div>
    <div class="cluster-center" dswCluster justify="center"></div>
    <div class="cluster-end" dswCluster justify="end" nowrap></div>
    <div class="cluster-fill-row" dswCluster>
      <span class="fill-always" dswClusterFill></span>
      <span class="fill-conditional" [dswClusterFill]="fill()"></span>
      <span class="fill-off" [dswClusterFill]="false"></span>
      <span class="rest"></span>
    </div>
    <div class="split" dswSplit>
      <div class="start"></div>
      <div class="end"></div>
    </div>
    <div class="split-large" dswSplit stackBelow="large" gap="line">
      <div class="start"></div>
      <div class="end"></div>
    </div>
    <div class="split-start" dswSplit startWidth="--app-month-width">
      <div></div>
      <div></div>
    </div>
    <div class="center" dswCenter></div>
    <main class="center-vertical" dswCenter vertical></main>
    <div class="center-narrow" dswCenter maxWidth="--app-form-width"></div>
    <div class="grid" dswGrid></div>
    <div class="grid-app" dswGrid minWidth="--app-tile" gap="label"></div>
    <div class="overlap" dswOverlap>
      <span></span><span dswOverlapTop></span>
    </div>
    <div class="columns" [dswTracks]="31" minWidth="--dsw-control-xs">
      <div class="bar" [dswTrack]="3" [span]="4"></div>
      <div class="day" [dswTrack]="1"></div>
    </div>
    <div class="columns-free" [dswTracks]="7"></div>
    <div class="sticky" dswSticky></div>
    <div class="sticky-bottom" dswSticky [edge]="bottom"></div>
    <div class="scroll-bar" dswScroll scrollbar></div>
    <div class="scroll-both" dswScroll axis="both"></div>
    <div class="scroll" dswScroll>
      <div class="pinned-top" dswSticky></div>
      <div class="pinned-start" dswSticky edge="start"></div>
      <div class="pinned-wide" dswSticky edge="start"></div>
    </div>
  `,
})
class Host {
  protected readonly bottom = "bottom";
  readonly fill = signal(true);
}

async function render(windowClass = signal<WindowClass>(WindowClass.Compact)) {
  TestBed.configureTestingModule({
    providers: [{ provide: Layout, useValue: { windowClass } }],
  });
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const el = host(fixture);
  const find = (selector: string): HTMLElement =>
    found(el, selector, HTMLElement);
  const css = (selector: string, property: string): string =>
    find(selector).style.getPropertyValue(property);
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
  };
  return { fixture, windowClass, find, css, settle };
}

describe("Stack align", () => {
  it("stretches its children unless told where they sit", async () => {
    const { find } = await render();
    expect(find(".stack").className).not.toContain("align");
    expect(find(".stack-start").classList).toContain("dsw-stack-align-start");
  });
});

describe("Scroll region", () => {
  it("shows a scrollbar only when asked", async () => {
    const { find } = await render();
    expect(find(".scroll").classList).not.toContain("dsw-scroll-bar");
    expect(find(".scroll-bar").classList).toContain("dsw-scroll-bar");
  });

  it("scrolls only the block axis by default and both axes on request", async () => {
    const { find } = await render();
    expect(find(".scroll").classList).not.toContain("dsw-scroll-both");
    expect(find(".scroll-both").classList).toContain("dsw-scroll-both");
  });
});

describe("Layout rank", () => {
  it("ranks every window class, in order", () => {
    const classes = Object.values(WindowClass);
    expect(Object.keys(WINDOW_CLASS_RANK).sort()).toEqual([...classes].sort());
    const ranks = classes.map((c) => WINDOW_CLASS_RANK[c]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });
});

describe("Layout primitives", () => {
  it("sets the stack class and gap property from the gap input", async () => {
    const { find, css } = await render();
    expect(find(".stack").classList).toContain("dsw-stack");
    expect(css(".stack", "--_stack-gap")).toBe("var(--dsw-space-group)");
    expect(css(".stack-section", "--_stack-gap")).toBe(
      "var(--dsw-space-section)",
    );
    expect(css(".stack-card", "--_stack-gap")).toBe("var(--dsw-space-card)");
  });

  it("puts the cluster row class, gap property and justify class on each input", async () => {
    const { find, css } = await render();
    expect(find(".cluster").classList).toContain("dsw-cluster");
    expect(find(".cluster").classList).toContain("dsw-cluster-justify-start");
    expect(find(".cluster").classList).not.toContain("dsw-cluster-nowrap");
    expect(find(".cluster-end").classList).toContain("dsw-cluster-nowrap");
    expect(css(".cluster", "--_cluster-gap")).toBe("var(--dsw-space-group)");
    expect(css(".cluster-row", "--_cluster-gap")).toBe("0");
    expect(find(".cluster").className).not.toContain("align");
    expect(find(".cluster-row").classList).toContain(
      "dsw-cluster-align-baseline",
    );
    expect(find(".cluster-row").classList).toContain(
      "dsw-cluster-justify-between",
    );
    expect(find(".cluster-center").classList).toContain(
      "dsw-cluster-justify-center",
    );
    expect(find(".cluster-end").classList).toContain("dsw-cluster-justify-end");
  });

  it("gives one item the free width, also only while a bound neighbour is missing", async () => {
    const { fixture, find } = await render();
    expect(find(".fill-always").classList).toContain("dsw-cluster-fill");
    expect(find(".fill-conditional").classList).toContain("dsw-cluster-fill");
    expect(find(".fill-off").classList).not.toContain("dsw-cluster-fill");
    fixture.componentInstance.fill.set(false);
    await fixture.whenStable();
    expect(find(".fill-always").classList).toContain("dsw-cluster-fill");
    expect(find(".fill-conditional").classList).not.toContain(
      "dsw-cluster-fill",
    );
  });

  it("names the width below which a split stacks", async () => {
    const { find, css } = await render();
    expect(find(".split").classList).toContain("dsw-split");
    expect(css(".split", "--_split-gap")).toBe("var(--dsw-space-group)");
    expect(find(".split").classList).toContain("dsw-split-medium");
    expect(find(".split-large").classList).toContain("dsw-split-large");
    expect(find(".split-large").classList).not.toContain("dsw-split-medium");
    expect(css(".split-large", "--_split-gap")).toBe("var(--dsw-space-line)");
  });

  it("takes the first part's width from a token only when told", async () => {
    const { find, css } = await render();
    expect(find(".split").classList).not.toContain("dsw-split-start-width");
    expect(css(".split", "--_split-start")).toBe("");
    expect(find(".split-start").classList).toContain("dsw-split-start-width");
    expect(css(".split-start", "--_split-start")).toBe(
      "var(--app-month-width)",
    );
  });

  it("names the narrowest column of a grid and its gap", async () => {
    const { css } = await render();
    expect(css(".grid", "--_grid-min")).toBe("var(--dsw-menu-max-width)");
    expect(css(".grid-app", "--_grid-min")).toBe("var(--app-tile)");
    expect(css(".grid-app", "--_grid-gap")).toBe("var(--dsw-space-label)");
  });

  it("widens a centre column from medium and sets its max-width token", async () => {
    const { windowClass, find, css, settle } = await render();
    expect(find(".center").classList).toContain("dsw-center");
    expect(find(".center").classList).not.toContain("dsw-center-wide");
    expect(css(".center", "--_center-max-width")).toBe("var(--dsw-page-width)");
    expect(css(".center-narrow", "--_center-max-width")).toBe(
      "var(--app-form-width)",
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

describe("Layout overlap and sticky", () => {
  it("centres on the block axis only with vertical", async () => {
    const { find } = await render();
    expect(find(".center").classList).not.toContain("dsw-center-vertical");
    expect(find(".center-vertical").classList).toContain("dsw-center-vertical");
  });

  it("stacks overlap children in one cell and lifts the marked one", async () => {
    const { find } = await render();
    expect(find(".overlap").classList).toContain("dsw-overlap");
    expect(find(".overlap > span:last-child").classList).toContain(
      "dsw-overlap-top",
    );
    expect(find(".overlap > span:first-child").classList).not.toContain(
      "dsw-overlap-top",
    );
  });

  it("sticks to the top by default and to the bottom on request", async () => {
    const { find } = await render();
    expect(find(".sticky").classList).toContain("dsw-sticky");
    expect(find(".sticky").classList).not.toContain("dsw-sticky-bottom");
    expect(find(".sticky-bottom").classList).toContain("dsw-sticky-bottom");
  });
});

describe("Layout columns", () => {
  it("counts the columns and places a child by its first column and span", async () => {
    const { css } = await render();
    expect(css(".columns", "--_tracks")).toBe("31");
    expect(css(".columns", "--_tracks-min")).toBe("var(--dsw-control-xs)");
    expect(css(".columns-free", "--_tracks-min")).toBe("");
    expect(css(".bar", "--_track")).toBe("3");
    expect(css(".bar", "--_track-span")).toBe("4");
    expect(css(".day", "--_track-span")).toBe("1");
  });
});

describe("Layout scroll region", () => {
  it("keeps the largest pinned size of each edge free for focus", async () => {
    let report: (entries: Partial<ResizeObserverEntry>[]) => void = () =>
      undefined;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        readonly observe = vi.fn();
        readonly unobserve = vi.fn();
        readonly disconnect = vi.fn();
        constructor(callback: typeof report) {
          report = callback;
        }
      },
    );
    const { find, css, settle } = await render();
    const entry = (
      selector: string,
      inlineSize: number,
      blockSize: number,
    ) => ({
      target: find(selector),
      borderBoxSize: [{ inlineSize, blockSize }],
    });

    expect(find(".pinned-start").classList).toContain("dsw-sticky-start");
    report([
      entry(".pinned-top", 900, 32),
      entry(".pinned-start", 120, 40),
      entry(".pinned-wide", 160, 40),
    ]);
    await settle();

    expect(css(".scroll", "--_scroll-top")).toBe("32px");
    expect(css(".scroll", "--_scroll-start")).toBe("160px");
    expect(css(".scroll", "--_scroll-bottom")).toBe("0px");
    vi.unstubAllGlobals();
  });
});
