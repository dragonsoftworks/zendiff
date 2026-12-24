// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import { Component, ViewEncapsulation } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ProseDirective } from "./prose";
import { found, host } from "../../util/dom.testing";

// The sheet is global in an app; unencapsulated, the host loads it as one.
@Component({
  imports: [ProseDirective],
  template: `
    <div class="doc" dswProse>
      <h2 i18n="@@test.prose.1" class="first">Title</h2>
      <p class="after-heading"></p>
      <p class="second"></p>
      <ul class="tasks">
        <li class="task"><input type="checkbox" /></li>
      </ul>
      <ul>
        <li class="bullet"></li>
      </ul>
    </div>
    <div class="small" dswProse size="compact"><p class="only"></p></div>
  `,
  styleUrl: "./prose.scss",
  encapsulation: ViewEncapsulation.None,
})
class Host {}

describe("dswProse", () => {
  async function render(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return host(fixture);
  }

  // jsdom computes no margins: the last rule that matches and sets it wins, every one weighing one class.
  function spaceBefore(root: HTMLElement, selector: string): string {
    const element = found(root, selector, Element);
    const values = [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .filter((rule) => rule instanceof CSSStyleRule)
      .filter((rule) => element.matches(rule.selectorText))
      .map((rule) => rule.style.getPropertyValue("margin-block-start"))
      .filter(Boolean);
    return values.at(-1) ?? "";
  }

  it("is document size by default and compact on request", async () => {
    const root = await render();
    expect(found(root, ".doc", Element).className).toContain("dsw-prose");
    expect(found(root, ".doc", Element).className).not.toContain("compact");
    expect(found(root, ".small", Element).className).toContain(
      "dsw-prose-compact",
    );
  });

  it("puts space before a block, none before the first", async () => {
    const root = await render();
    expect(spaceBefore(root, ".first")).toBe("");
    expect(spaceBefore(root, ".second")).toContain("--dsw-prose-gap");
    expect(spaceBefore(root, ".after-heading")).toContain(
      "--dsw-prose-title-gap",
    );
    expect(spaceBefore(root, ".only")).toBe("");
  });

  it("fits tables in their column with wrapping cells and no scroll box", async () => {
    await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent ?? "")
      .join("")
      .replace(/\s+/g, "");
    expect(css).not.toContain("dsw-prose-scroll");
    expect(css).not.toContain("overflow-x:auto");
    expect(css).not.toContain("--dsw-prose-cell-min");
    expect(css).toMatch(/\.dsw-prose:where\(table\)\{[^}]*inline-size:100%/);
    expect(css).toMatch(
      /\.dsw-prose:where\(th,td\)\{[^}]*overflow-wrap:anywhere/,
    );
    expect(css).toMatch(
      /\.dsw-prose:where\(table\)\{[^}]*font:var\(--dsw-text-body\)/,
    );
    expect(css).toMatch(
      /\.dsw-prose:where\(th\)\{[^}]*overflow-wrap:break-word/,
    );
  });

  it("drops the marker of a task item only", async () => {
    const root = await render();
    expect(getComputedStyle(found(root, ".task", Element)).listStyleType).toBe(
      "none",
    );
    expect(
      getComputedStyle(found(root, ".bullet", Element)).listStyleType,
    ).not.toBe("none");
  });
});
