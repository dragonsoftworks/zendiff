// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-260-g3a909817; rerun bin/preset.
// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-92-g0f175ead; rerun bin/preset.
import { CdkDrag } from "@angular/cdk/drag-drop";
import { By } from "@angular/platform-browser";
import { DswTreeDropPosition } from "./tree.component";
import { render, dragOver } from "./tree.testing";

describe("DswTree reordering", () => {
  it("emits before, after and inside by the pointer position and shows the indicator", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    await ctx.settle();
    await dragOver(ctx, "readme.md", "src", 0.1);
    await dragOver(ctx, "readme.md", "src", 0.9);
    await dragOver(ctx, "readme.md", "src", 0.5);
    expect(
      ctx.host.moves.map((m) => [m.node.id, m.target.id, m.position]),
    ).toEqual([
      ["readme", "src", "before"],
      ["readme", "src", "after"],
      ["readme", "src", "inside"],
    ]);
    expect(ctx.items().some((i) => i.hasAttribute("data-drop"))).toBe(false);
  });

  it("refuses a drop on the node itself or on a disabled node", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    await ctx.settle();
    await dragOver(ctx, "readme.md", "readme.md", 0.5);
    await dragOver(ctx, "readme.md", "disabled", 0.5);
    expect(ctx.host.moves).toEqual([]);
  });

  it("does not drag disabled nodes and does not reorder unless reorderable", async () => {
    const ctx = await render();
    expect(ctx.item("readme.md").classList.contains("cdk-drag-disabled")).toBe(
      true,
    );
    ctx.host.reorderable.set(true);
    await ctx.settle();
    expect(ctx.item("readme.md").classList.contains("cdk-drag-disabled")).toBe(
      false,
    );
    expect(ctx.item("disabled").classList.contains("cdk-drag-disabled")).toBe(
      true,
    );
  });
});

describe("DswTree canDrop", () => {
  it("shows no indicator and emits nothing for refused targets", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    ctx.host.canDrop.set((move) => move.target.id !== "src");
    await ctx.settle();
    await dragOver(ctx, "readme.md", "src", 0.5);
    expect(ctx.host.moves).toEqual([]);
    ctx.host.canDrop.set(
      (move) => move.position !== DswTreeDropPosition.Before,
    );
    await ctx.settle();
    await dragOver(ctx, "readme.md", "src", 0.1);
    await dragOver(ctx, "readme.md", "src", 0.9);
    expect(ctx.host.moves.map((m) => m.position)).toEqual(["after"]);
  });

  it("refuses Alt+Arrow moves", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    ctx.host.canDrop.set(() => false);
    await ctx.settle();
    ctx.item("readme.md").dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowUp",
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(ctx.host.moves).toEqual([]);
  });

  it("cancels a pointer drag on Escape: indicator cleared, nothing emitted", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    await ctx.settle();
    await dragOver(ctx, "readme.md", "src", 0.5, async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await ctx.settle();
      expect(ctx.items().some((i) => i.hasAttribute("data-drop"))).toBe(false);
    });
    expect(ctx.host.moves).toEqual([]);
  });
});

describe("DswTree rowEndReveal", () => {
  it("marks the slot only for hover and defaults to always", async () => {
    const ctx = await render();
    const slot = (): HTMLElement | null =>
      ctx.item("src").querySelector<HTMLElement>(".actions");
    expect(slot()?.getAttribute("data-reveal")).toBe("always");
    ctx.host.reveal.set("hover");
    await ctx.settle();
    expect(slot()?.getAttribute("data-reveal")).toBe("hover");
    expect(slot()?.querySelector(".end-action")).toBeTruthy();
  });
});

describe("DswTree whole-row drag", () => {
  it("has no drag handle, waits for a long press on touch and keeps a link from dragging itself", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    await ctx.settle();
    const item = ctx.item("readme.md");
    const drag = ctx.fixture.debugElement
      .queryAll(By.directive(CdkDrag))
      .find((entry) => entry.nativeElement === item)
      ?.injector.get(CdkDrag);
    expect(drag?.dragStartDelay).toEqual({ touch: 400, mouse: 0 });
    expect(item.querySelector(".drag-slot, .cdk-drag-handle")).toBeNull();
    const dragstart = new Event("dragstart", {
      bubbles: true,
      cancelable: true,
    });
    item.querySelector("a")?.dispatchEvent(dragstart);
    expect(dragstart.defaultPrevented).toBe(true);
  });

  it("covers the window with the grabbing cursor only while a row drags", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    await ctx.settle();
    const shield = ctx.el.querySelector<HTMLElement>(".drag-shield");
    if (!shield) throw new Error("no shield");
    const toggle = vi.fn();
    shield.togglePopover = toggle;
    await dragOver(ctx, "readme.md", "src", 0.5);
    expect(toggle.mock.calls).toEqual([[true], [false]]);
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent)
      .join("")
      .replace(/\s+/g, "");
    expect(css).toMatch(/\.drag-shield\[[^{]*\{[^}]*cursor:grabbing/);
  });
});

describe("DswTree canDrag", () => {
  it("starts no pointer drag and no Alt+Arrow move for refused rows", async () => {
    const ctx = await render();
    ctx.host.reorderable.set(true);
    ctx.host.canDrag.set((node) => node.id !== "readme");
    await ctx.settle();
    expect(ctx.item("readme.md").classList.contains("cdk-drag-disabled")).toBe(
      true,
    );
    expect(ctx.item("src").classList.contains("cdk-drag-disabled")).toBe(false);
    ctx.item("readme.md").dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowUp",
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(ctx.host.moves).toEqual([]);
  });
});

describe("DswTree keyboard reordering", () => {
  it("moves by Alt+Arrow on the focused row", async () => {
    const ctx = await render();
    const { host, item, settle, key } = ctx;
    key(item("readme.md"), "ArrowUp");
    expect(host.moves).toEqual([]);
    host.reorderable.set(true);
    await settle();
    const alt = (el: HTMLElement, k: string): void => {
      el.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: k,
          altKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    };
    alt(item("readme.md"), "ArrowUp");
    alt(item("readme.md"), "ArrowRight");
    alt(item("src"), "ArrowDown");
    const summary = (): unknown[] =>
      host.moves.map((m) => [m.node.id, m.target.id, m.position]);
    expect(summary()).toEqual([
      ["readme", "src", "before"],
      ["readme", "src", "inside"],
      ["src", "readme", "after"],
    ]);
    host.expanded.set(["src"]);
    await settle();
    alt(item("lib.ts"), "ArrowLeft");
    alt(item("lib.ts"), "ArrowRight");
    alt(item("app"), "ArrowLeft");
    expect(summary().slice(3)).toEqual([
      ["lib", "src", "after"],
      ["lib", "app", "inside"],
      ["app", "src", "after"],
    ]);
  });
});

describe("DswTree knobs", () => {
  it("reads the tree bottom inset knob", async () => {
    await render();
    const styles = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent)
      .join("\n");
    expect(styles).toContain("var(--dsw-tree-bottom-inset)");
  });

  it("reads the row height knob", async () => {
    await render();
    const styles = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent)
      .join("\n");
    expect(styles).toContain("var(--dsw-tree-row-height, var(--dsw-row))");
  });
});

describe("DswTree row box", () => {
  it("is the text plus equal padding, with the same inset at both ends", async () => {
    await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent)
      .join("")
      .replace(/\s+/g, "");
    expect(css).toContain(
      "padding-block:calc((var(--dsw-tree-row-height,var(--dsw-row))-1lh)/2)",
    );
    expect(css).toContain(
      "padding-inline:var(--dsw-row-pad-start)var(--dsw-row-pad)",
    );
    expect(css).toContain(
      "inline-size:calc(var(--_tree-level)*var(--dsw-space-group)+var(--dsw-icon-sm))",
    );
  });
});

describe("DswTree hidden actions", () => {
  it("take no space and no clicks until the row is hovered or focused within", async () => {
    await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent)
      .join("")
      .replace(/\s+/g, "");
    const hover = css.slice(
      css.indexOf("@media(hover:hover)"),
      css.indexOf(".item.dragging"),
    );
    expect(hover).not.toContain("position:absolute");
    expect(hover).toContain("opacity:0;pointer-events:none");
    expect(hover).toContain("opacity:1;pointer-events:auto");
    expect(hover).toContain(":focus-within");
    expect(hover).toContain("var(--_tree-row-bg)");
  });
});

describe("DswTree revealed actions", () => {
  it("lie just before the row menu and add nothing to the row's height", async () => {
    await render();
    const css = [...document.head.querySelectorAll("style")]
      .map((style) => style.textContent)
      .join("")
      .replace(/\s+/g, "");
    const hover = css.slice(css.indexOf("@media(hover:hover)"));
    expect(hover).toMatch(/\.actions\[[^{]*\{grid-column:2;?\}/);
    expect(hover).toContain("block-size:0;min-block-size:100%");
    expect(css).not.toContain("--dsw-control-xs))");
  });

  it("take no space and cover nothing in a row that has none", async () => {
    const ctx = await render();
    const slot = ctx.item("src").querySelector<HTMLElement>(".actions");
    if (!slot) throw new Error("no actions slot");
    slot.replaceChildren(document.createComment(""));
    expect(getComputedStyle(slot).display).toBe("none");
  });

  it("stay after the menu and the content in the DOM", async () => {
    const ctx = await render();
    const main = ctx.item("readme.md").querySelector(".row > .main");
    expect(
      [...(main?.children ?? [])].map((child) => child.classList[0]),
    ).toEqual(["content", "slot", "slot"]);
    expect(main?.children[2]?.classList.contains("actions")).toBe(true);
  });
});
